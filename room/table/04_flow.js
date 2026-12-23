  /* ── 조각 04_flow.js — 판 위 고르기 · 뒷면 창 · 결정 · 펴기 · 끝내기 · 막간 ── */
  /* 12-09 09:19 망령 「판정은 … 저 판정 ui 에서 한 번에 보고 설정해서 굴릴 수 있게」 → 09:20 「아 아니네 판정 칸이 있긴 있어야겠다」 · 「판정 자체는 냅두되 저 판정 ui 만 개선하고」:
     「판정」을 누르면 종류를 고르는 창은 그대로 뜨고, 판정 띠 안에서도 종류 딱지로 바로 바꿀 수 있다(room/testview.js kindsHtml). 이미 판정 중이면 띠로 데려간다. */
  function openTestMenu() {
    const seat = actor(table());
    if (!seat) {
      return;
    }
    if (table().test) {
      root().querySelector('.rtest').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      return;
    }
    openDialog('testMenu', { table: table(), seatId: seat.id, canSeeHand: canSeeHand(seat) });
  }

  /* 빈 칸 고르기를 시작한다. done(next, row, col) 이 고른 칸으로 탁자를 고친다. */
  /* 12-09 09:22 망령 (장소 이름 목록 창) 「이런 건 이미지를 띄워주던지 아님 걍 보드 클릭해서 배치할 수 있게 하면 되잖아」:
     장소를 고르는 일은 이름 목록 대신 판에서 그 장소를 누른다. done(next, 장소 uid — 「판 밖」이면 빈 글). */
  /* 12-17 02:13 망령 (출현 장소 그림 타일 창) 「맵 연결 구조를 알아먹을 수 없으니 … 이미 나와있는 맵에서 버튼 누르라고」: only 를 주면 그 장소들만 빛나고 그것만 눌린다(판 밖에 두기 없음). */
  function pickPlace(hint, done, only = null) {
    ui.placePick = { hint, done, only };
    dialogs().close();
    show();
    lookAtBoard();
  }

  /* 고르기를 시작하면 맵이 보이게 — 휴대폰에서는 현황판 아래에 있어 넘겨야 보였다. */
  function lookAtBoard() {
    root().querySelector('.felt').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  function finishPlacePick(placeUid) {
    const only = ui.placePick.only;
    if (only && !only.includes(placeUid)) {
      return;
    }
    const { done, asked } = ui.placePick;
    ui.placePick = null;
    if (asked) {
      show();
      takeTargetPlace(asked, placeUid);
      return;
    }
    change((next) => done(next, placeUid));
  }

  function pickSlot(hint, done, cells = null) {
    ui.pick = { hint, done, cells };
    dialogs().close();
    show();
    keepSight();
    lookAtBoard();
  }

  /* 장소 하나를 다른 칸으로: 빈 칸을 누르면 그 칸으로, 다른 장소를 누르면 자리 맞바꾸기(12-23 22:17). */
  function pickPlaceCell(uid) {
    pickSlot(
      '「' + MKH.data.placeName(rules().placeOf(table(), uid)) + '」을(를) 옮길 칸을 골라 주세요. 다른 장소를 누르면 자리를 맞바꿔요.',
      (next, row, col) => {
        Object.assign(rules().placeOf(next, uid), { row, col });
      },
    );
    ui.pick.swap = uid;
  }

  /* 판의 장소를 눌렀을 때: 고르는 중이면 그 답, 「장소 옮기기」를 켰으면 옮길 칸 고르기, 아니면 장소 창. */
  function pressPlace(uid) {
    const moving = ui.pick && ui.pick.swap;
    if (moving) {
      ui.pick = null;
      change((next) => rules().swapPlacesByHand(next, moving, uid));
      show();
    } else if (ui.placePick) {
      finishPlacePick(uid);
    } else if (ui.movePlaces && !ui.pick) {
      pickPlaceCell(uid);
    } else {
      openPlace(uid);
    }
  }

  /* 칸 고르기 중엔 판이 한 칸 오른쪽 아래로 밀려 그려진다(drawSlots) — 좁은 화면에서 보던 자리가 그대로 보이게 그만큼 넘긴다. */
  function keepSight() {
    const felt = root().querySelector('.felt');
    const zoom = Number(felt.querySelector('.mapbox').style.zoom) || 1;
    if (table().places.length) {
      felt.scrollBy(MKH.locmap.CELL.width * zoom, MKH.locmap.CELL.height * zoom);
    }
  }

  /* 판 위(빈 칸)의 은폐 카드 고르기 — 그림자 속 장소. done(next, 고른 카드 id). */
  function pickMini(hint, ids, done) {
    ui.miniPick = { hint, ids, done };
    dialogs().close();
    show();
    lookAtBoard();
  }

  function finishMiniPick(id) {
    const { ids, done } = ui.miniPick;
    if (ids.includes(id)) {
      ui.miniPick = null;
      thenDecide(() => change((next) => done(next, id)));
    }
  }

  /* 12-09 시트의 초상 · 스탠딩 · 표정을 바꿔도 이미 앉은 조사자는 옛 그림 그대로였다(「다시 펴기」는 덱과 손까지 새로 편다) —
     시트를 다시 받을 때 앉아 있는 조사자의 초상과 화자(스탠딩 · 표정)만 새 그림으로 맞춘다. 덱 · 손 · 수치는 건드리지 않는다. */
  function refreshSeatArt() {
    const seated = MKH.store.list('sheets').filter((sheet) => table().seats[sheet.id]);
    const stale = seated.filter((sheet) => sheet.portrait && table().seats[sheet.id].portrait !== sheet.portrait);
    if (stale.length) {
      change((next) => stale.forEach((sheet) => (next.seats[sheet.id].portrait = sheet.portrait)));
    }
    if (seated.length) {
      host().putSpeakers(seated);
    }
  }

  async function openSeatAdd() {
    await MKH.store.load();
    refreshSeatArt();
    const items = MKH.store.list('sheets').map((sheet) => ({ id: sheet.id, sheet }));
    openTargets('seatAdd', '', items, {
      title: '조사자 불러오기',
      hint: '세션 노트의 시트를 지금 다시 받았어요(앉아 있는 조사자의 그림도 새로 맞췄어요). 이미 앉은 조사자를 고르면 덱과 손을 새로 펴요.',
    });
  }

  /* 이 브라우저에 기억하는 켜고 끄는 것들(방에 쓰지 않는다 — 사람마다 다르게). 기억하지 못하면 이 화면에서만(ui.switches).
     12-15 15:17 망령 「혼돈 주머니는 접어둘 수 있게」 · 16:35 「빈 슬롯은 보드에서 숨김처리 … 체크」(기본은 숨김) · 17:01 「조사자 현황판 … 접었다 폈다」. */
  const SWITCHES = { bagFold: 'mkh.room.bagFold', emptySlots: 'mkh.room.emptySlots', seatsFold: 'mkh.room.seatsFold' };

  function switchOn(name) {
    try {
      return localStorage.getItem(SWITCHES[name]) === '1';
    } catch (error) {
      return Boolean(ui.switches[name]);
    }
  }

  function flipSwitch(name) {
    ui.switches[name] = !switchOn(name);
    try {
      localStorage.setItem(SWITCHES[name], ui.switches[name] ? '1' : '0');
    } catch (error) {
      /* 기억하지 못하면 이 화면에서만. */
    }
    show();
  }

  /* 12-15 망령 「시작할 때 캠페인 가이드도 안 띄워주고」 · 「캠페인 가이드는 어디서 보지?」: 캠페인 안내 창(라운드 칸의 「캠페인 안내」).
     자료는 묶음마다 한 파일이라 열 때 받는다(room/story.js). 탁자를 펴면 모두의 화면에 한 번 저절로 뜬다(table.opened 를 이 브라우저에 적어 둔다). */
  const GUIDE_SEEN_KEY = 'mkh.room.guide';

  /* 이 탁자의 안내 자료 { own(오리지널의 줄) | data, scene } — 없으면 null. */
  async function guideOf(current) {
    const own = MKH.roomscene.customGuide(current.scen);
    if (own) {
      return own.length ? { own } : null;
    }
    const { folder } = await story().placeOf(current.ref);
    const data = folder ? await story().load(folder) : null;
    const scene = data && story().sceneOf(data, current, MKH.store.get('campaigns', current.run));
    return scene ? { data, scene } : null;
  }

  async function openGuide(quiet) {
    const current = table();
    const found = await guideOf(current).catch(() => null);
    if (found) {
      openDialog('guide', Object.assign({ table: table() }, found));
    } else if (!quiet) {
      MKH.app.status('이 시나리오는 캠페인 안내 자료가 없어요(자료에 없는 묶음 — 오리지널이면 제작 화면 「④ 도입 · 결말」에 적어요).');
    }
  }

  /* 1부 · 2부처럼 한 참조 카드로 여러 번 하는 시나리오에서 지금 하는 장면을 바꾼다. 준비의 답은 장면마다 다르니 비운다. */
  function partPick({ id }) {
    const kind = dialogs().openKind();
    change((next) => Object.assign(next, { part: id, prep: null }));
    return kind === 'finish' ? openFinish() : openGuide(true);
  }

  /* 캠페인 안내 창의 「진행에 적기」: 준비에서 생긴 일을 진행 기록 「막간:prep:<장면>」에 적고, 카드 · 외상은 이 탁자의 조사자에게도 넣는다. */
  async function prepWrite() {
    const { data, scene } = (await guideOf(table())) || {};
    if (!scene) {
      return;
    }
    const pick = dialogs().finishPick;
    const interlude = { id: 'prep:' + scene, name: '준비 — ' + table().name };
    const walk = story().walkPrep(table(), data, scene);
    await writeStory(interlude, table().run, Object.assign({}, walk, { lines: walk.writes }));
    if (pick.done) {
      change((next) => {
        next.prep = Object.assign({}, next.prep, { written: scene });
        rules().takePrep(next, pick.seats);
      });
      openGuide(true);
    }
  }

  /* 12-17 02:39 망령 「라운드 시작시에 강제로 가설 고르게 창 띄우기」: 아직 안 고른 고르기 창(state.js buttonAsks)이 있으면 그 카드 주인의 화면에 한 번 띄운다.
     그 창을 만든 조작을 한 화면에도(주인이 자리에 없을 때 — ui.askFresh). 닫으면 판 위 띠 「고를 것이 있어요」에서 다시 연다. */
  /* 12-17 05:09 ~ 05:38 (팀원 제보 · 망령): 주요사건 · 주요목적을 넘기면(손으로든 파멸이 차서 저절로든) 모두의 화면에 넘긴 카드의 뒷면 창을 한 번 —
     자동화한 일은 기록에, 못 한 일은 이 창의 글대로 손으로. 다른 창이 열려 있으면 그 창을 닫을 때(dialogClose → offerAsk). 본 것은 이 브라우저에 적어 둔다. */
  const FLIP_SEEN_KEY = 'mkh.room.flipSeen';

  function offerFlipShow(current) {
    const shown = current.flipShow;
    if (!shown || dialogs().isOpen() || localStorage.getItem(FLIP_SEEN_KEY) === shown.stamp) {
      return false;
    }
    localStorage.setItem(FLIP_SEEN_KEY, shown.stamp);
    openFlipShow();
    return true;
  }

  /* 12-23 00:40 망령 「폭로를 우측 채팅창으로만 처리하고 안 보여줘서」: 방금 공개한 카드들의 폭로 창 — 뽑은 조사자의 화면과 조작한 화면에 한 번.
     다른 화면에는 조우 덱 칸의 공개한 줄에 흐린 카드로 남아 누르면 같은 창이 뜬다. */
  const REVEAL_SEEN_KEY = 'mkh.room.revealSeen';

  function offerReveals(current) {
    const shown = current.revealShow;
    const mine = shown && (ui.revealHere === shown.stamp || shown.cards.some((card) => card.seat === host().seatId()));
    if (!mine || dialogs().isOpen() || localStorage.getItem(REVEAL_SEEN_KEY) === shown.stamp) {
      return false;
    }
    localStorage.setItem(REVEAL_SEEN_KEY, shown.stamp);
    openReveals();
    return true;
  }

  function openReveals() {
    const current = table();
    if (current.revealShow) {
      openDialog('reveals', {
        cards: current.revealShow.cards.map((card) => Object.assign({ who: (current.seats[card.seat] || {}).name || '' }, card)),
      });
    }
  }

  function revealsOpen() {
    return dialogs().isOpen() && dialogs().openKind() === 'reveals';
  }

  /* 폭로 창이 떠 있으면 그 뒤에 열 창(결정 · 고르는 폭로 · 피해 나누기)은 닫은 다음에 차례로 연다. */
  function afterReveals(open) {
    if (revealsOpen()) {
      ui.afterReveals = (ui.afterReveals || []).concat(open);
    } else {
      open();
    }
  }

  /* 창을 닫은 뒤: 미뤄 둔 창이 있으면 그것부터, 없으면 이 화면이 답할 것(고르기 · 뒷면 창)을. */
  function afterClose() {
    const [next, ...rest] = ui.afterReveals || [];
    ui.afterReveals = rest;
    if (next) {
      next();
    } else if (table()) {
      offerAsk(table());
    }
  }

  function openFlipShow() {
    const current = table();
    const shown = current.flipShow;
    if (!shown) {
      return;
    }
    const agenda = rules().isAgendaDeck(shown.deck);
    const deck = current[shown.deck];
    const now = deck.done ? '' : deck.codes[deck.at];
    const card = cardOf(shown.code);
    const choosing = current.flipChoice === shown.code;
    const branching = current.flipBranch && current.flipBranch.code === shown.code;
    ui.focus = { reopen: openFlipShow };
    openDialog('sheet', {
      title: (agenda ? '주요사건' : '주요목적') + '을 넘겼어요 — 「' + card.name + '」 뒷면' + (card.back_name ? ' 「' + card.back_name + '」' : ''),
      code: shown.code,
      textSide: 'back',
      art: `<div class="tcard sideways" data-wide="1" data-code="${MKH.text.escape(shown.code)}">${MKH.locmap.sprite(shown.code, { back: true, big: true })}</div>`,
      note:
        '탁자가 한 일은 기록 · 「자동 처리」 띠에 있어요. 글이 한국어 자료에 없으면 그림에서 읽어 주세요 — 자동으로 못 한 일은 뒷면 글대로 손으로 해요.' +
        (now ? ' 새 ' + (agenda ? '주요사건' : '주요목적') + ': 「' + cardOf(now).name + '」.' : ''),
      body: branchBodyHtml(current, shown.code),
      primary: (choosing ? [['flipOpen', '뒷면에서 고르기', { id: shown.code, primary: true }]] : [])
        .concat(branchButtons(current, shown.code))
        .concat(deck.fork ? [['forkOpen', '다음 장 고르기', { id: shown.deck, primary: !choosing && !branching }]] : [])
        .concat(now ? [['threadOpen', '새 ' + (agenda ? '주요사건' : '주요목적') + ' 보기', { id: shown.deck }]] : []),
      secondary: [['zoomBack', '뒷면 크게 보기', { id: shown.code }]],
    });
  }

  /* 12-17 08:19 망령 「자동화 할만한건 하자」: 기록지를 보고 갈리는 뒷면(table.flipBranch) — 물음 · 진행의 기록지 줄 · 답 단추. 탁자는 고르지 않는다. */
  function pendingBranches(current, code) {
    const done = current.branchDone || [];
    return MKH.auto
      .flipBranches(code)
      .map((branch, index) => Object.assign({ index }, branch))
      .filter((branch) => !done.includes(code + ':' + branch.index));
  }

  function branchButtons(current, code) {
    if (!current.flipBranch || current.flipBranch.code !== code) {
      return [];
    }
    return pendingBranches(current, code).flatMap((branch) =>
      rules()
        .openAnswers(current, code, branch.index)
        .map((at) => ['flipBranch', branch.options[at].label, { id: code, by: branch.index + ':' + at, primary: true }]),
    );
  }

  function branchBodyHtml(current, code) {
    const branches = current.flipBranch && current.flipBranch.code === code ? pendingBranches(current, code) : [];
    if (!branches.length) {
      return '';
    }
    const run = current.run ? MKH.store.get('campaigns', current.run) : null;
    const logged = MKH.campaign.loggedLines(run, current.scen);
    const escape = MKH.text.escape;
    return (
      branches.map((branch) => `<p class="branchq"><b>${escape(branch.question)}</b></p>`).join('') +
      (logged.length
        ? `<details class="branchlog"><summary>진행 기록지에 적힌 줄 ${logged.length}개</summary><ul>${logged
            .map((line) => `<li>${escape(line)}</li>`)
            .join('')}</ul></details>`
        : '<p class="hint">이어 둔 진행의 기록지 줄이 없어요 — 세션 노트의 캠페인 기록지를 보고 답해 주세요.</p>')
    );
  }

  const BRANCH_SEEN_KEY = 'mkh.room.branchSeen';

  function openFlipBranch() {
    const current = table();
    const code = current.flipBranch && current.flipBranch.code;
    if (!code) {
      return;
    }
    ui.focus = { reopen: openFlipBranch };
    openDialog('sheet', {
      title: '「' + cardOf(code).name + '」 뒷면 — 기록지를 보고 답해요',
      code,
      textSide: 'back',
      art: `<div class="tcard sideways" data-wide="1" data-code="${MKH.text.escape(code)}">${MKH.locmap.sprite(code, { back: true, big: true })}</div>`,
      body: branchBodyHtml(current, code),
      primary: branchButtons(current, code),
      secondary: [['zoomBack', '뒷면 크게 보기', { id: code }]],
    });
  }

  function offerFlipBranch(current) {
    const branch = current.flipBranch;
    if (!branch || dialogs().isOpen() || localStorage.getItem(BRANCH_SEEN_KEY) === branch.stamp) {
      return false;
    }
    localStorage.setItem(BRANCH_SEEN_KEY, branch.stamp);
    openFlipBranch();
    return true;
  }

  /* 12-17 09:27 쓰러지면 뒤집는 적: 다른 면 카드 창을 모두에게 한 번(이 브라우저에 본 것을 적어 둔다). */
  const BACK_SEEN_KEY = 'mkh.room.backSeen';

  /* 12-17 11:43 망령 「해」(이야기 카드): 뒷면 창에 그 이야기 카드 줄의 일을 하는 단추 — 「뒷면 글대로 처리」 + 고르는 「주요목적 넘기기」. ctx 는 ui.story 에. */
  const STORY_WORDS = { '승점 더미로': '승점 더미로', '붙은 카드 버리기': '붙은 카드 버리기', '모두 옮기기': '모두 옮기기' };

  function storyButtons(ctx) {
    const steps = MKH.auto.storySteps(ctx.story);
    ui.story = ctx;
    const doing = steps.filter((step) => step !== '주요목적 넘길 수 있음');
    /* 일이 길면(결정 · 조건) 단추에는 이름만 — 글은 창에 같이 보인다. */
    const words = doing.map((step) => STORY_WORDS[step.split(' ').slice(0, 2).join(' ')]);
    const label = (ctx.story === ctx.front ? '글대로 처리' : '뒷면 글대로 처리') + (words.every(Boolean) ? ' — ' + words.join(' · ') : '');
    return (doing.length ? [['storyDo', label, { primary: true }]] : []).concat(
      steps.includes('주요목적 넘길 수 있음') ? [['advance', '주요목적 넘기기 (넘기기로 했다면)', { id: 'act' }]] : [],
    );
  }

  /* 장소 카드의 뒷면이 이야기 카드면 그 번호(장막이 아닌 것 — 장막은 「장막 걷기」로). */
  function placeStory(place) {
    const back = cardOf(place.code).back_link;
    return back && cardOf(back).type_code === 'story' ? back : '';
  }

  function openPlaceStory(uid) {
    const place = rules().placeOf(table(), uid);
    const story = placeStory(place);
    openDialog('sheet', {
      title: '「' + MKH.data.placeName(place) + '」 뒷면 — 「' + cardOf(story).name + '」',
      code: place.code,
      textSide: 'back',
      artBack: true,
      note: '뒷면 글대로 해 주세요. 단추는 꼴이 정해진 일만 해요.',
      secondary: storyButtons({ story, place: uid, front: place.code }).concat([['zoomBack', '뒷면 크게 보기', { id: place.code }]]),
    });
  }

  function backShowTitle(shown) {
    if (shown.drawn) {
      return '이야기 — 「' + cardOf(shown.code).name + '」';
    }
    const what = shown.turned ? '뒤집었어요' : '쓰러뜨렸어요';
    return MKH.text.josa('「' + cardOf(shown.from).name + '」을(를) ' + what + ' — 다른 면 「' + cardOf(shown.code).name + '」');
  }

  /* 12-23 22:03 망령 「알림만 띄우는 요소 더 자동화」: 「다른 면을 살펴본다」 — 글과 그림만 펴고 처리 단추는 두지 않는다. */
  function openLookedFace(shown) {
    const linked = shown.code !== shown.from;
    openDialog('sheet', {
      title: '「' + cardOf(shown.from).name + '」의 다른 면' + (linked ? ' — 「' + cardOf(shown.code).name + '」' : ''),
      code: shown.code,
      textSide: linked ? '' : 'back',
      art: `<div class="tcard" data-code="${MKH.text.escape(shown.code)}">${MKH.locmap.sprite(shown.from, { back: true, big: true })}</div>`,
      note: '살펴보기만 해요 — 글대로 하지는 않아요.',
      secondary: [linked ? ['zoom', '크게 보기', { id: shown.code }] : ['zoomBack', '크게 보기', { id: shown.from }]],
    });
  }

  function offerBackShow(current) {
    const shown = current.backShow;
    if (!shown || dialogs().isOpen() || localStorage.getItem(BACK_SEEN_KEY) === shown.stamp) {
      return false;
    }
    localStorage.setItem(BACK_SEEN_KEY, shown.stamp);
    if (shown.look) {
      openLookedFace(shown);
      return true;
    }
    openDialog('sheet', {
      title: backShowTitle(shown),
      code: shown.code,
      art: `<div class="tcard" data-code="${MKH.text.escape(shown.code)}">${MKH.locmap.sprite(shown.from, { back: shown.code !== shown.from, big: true })}</div>`,
      note: '다른 면의 글대로 해 주세요. 단추는 꼴이 정해진 일만 해요.',
      secondary: storyButtons({ story: shown.code, front: shown.from, uid: shown.uid, place: shown.place, seat: shown.seat }).concat([
        ['zoom', '크게 보기', { id: shown.code }],
      ]),
    });
    return true;
  }

  /* 뒷면의 물음에 답할 캠페인 안내 자료를 미리 받아 둔다(진행을 이어 둔 탁자만, 한 번). */
  function warmRecords(current) {
    if (current.run) {
      /* 받고 나야 기록지의 물자를 읽으니, 배낭이 있으면 더미가 뜨게 한 번 다시 그린다. */
      const drawPacks = () => table() && rules().packsOf(table()) && show();
      MKH.tablejudge.need(current.ref, drawPacks).catch(() => {});
    }
  }

  function offerAsk(current) {
    warmRecords(current);
    if (offerReveals(current) || offerFlipShow(current) || offerFlipBranch(current) || offerBackShow(current)) {
      return;
    }
    const mine = host().seatId();
    const ask = rules()
      .buttonAsks(current)
      .find((item) => (item.seat.id === mine || ui.askFresh.has(askKey(item))) && !ui.asked.has(askKey(item)));
    if (ask && !dialogs().isOpen()) {
      ui.asked.add(askKey(ask));
      openAsk(ask.seat.id + '|' + ask.uid);
      return;
    }
    const attach = rules()
      .attachAsks(current)
      .find((item) => (item.seat.id === mine || openedHere(current)) && !ui.asked.has('붙이기|' + item.seat.id + '|' + item.uid));
    if (attach && !dialogs().isOpen()) {
      ui.asked.add('붙이기|' + attach.seat.id + '|' + attach.uid);
      openAttachPick(attach.seat.id + '|' + attach.uid);
    }
  }

  /* 12-17 03:51 망령 「카드 고르는 기능 어디갔어」: 시작에 붙일 카드 고르기 창은 그 조사자 주인의 화면에만 떴다 — 한 사람이 펴고 여럿을 맡거나
     주인이 아직 자리에 앉지 않았으면 아무 데도 안 떴다. 탁자를 편 화면에도 띄운다(띠의 「고를 것이 있어요」는 누구나 누른다). */
  function openedHere(current) {
    return Boolean(current.opened) && ui.openedHere === current.opened;
  }

  function freshAsks(before, after) {
    const old = new Set(rules().buttonAsks(before).map(askKey));
    return new Set(
      rules()
        .buttonAsks(after)
        .map(askKey)
        .filter((key) => !old.has(key)),
    );
  }

  function askKey(ask) {
    return ask.seat.id + '|' + ask.uid + '|' + ask.round;
  }

  function openAsk(id) {
    const [seatId, uid] = id.split('|');
    const ask = rules()
      .buttonAsks(table())
      .find((item) => item.seat.id === seatId && item.uid === uid);
    if (!ask) {
      return;
    }
    const choices = rules()
      .cardButtonsFor(ask.seat, ask.item)
      .filter(({ button }) => button.label.startsWith(ask.prefix));
    openDialog('sheet', {
      title: cardOf(ask.item.code).name + ' — ' + ask.prefix,
      code: ask.item.code,
      note: ask.seat.name + '의 카드예요. 이번 라운드에 쓸 것을 하나 골라 주세요. 고른 것에 맞는 반응 단추만 판정 띠에 떠요.',
      primary: choices.map(({ button, index }) => [
        'askPress',
        button.label.slice(ask.prefix.length).replace(/^\s*—\s*/, ''),
        { id: id + '|' + index, primary: true },
      ]),
      secondary: [['dialogClose', '나중에']],
    });
  }

  /* 고르기 창의 「무엇을 고르나」. */
  function pickWhat(pick) {
    if (pick.from === 'hollows') {
      return pick.gone ? '게임에서 뺄 공허' : '주인 손으로 돌려줄 공허';
    }
    if (pick.from === 'encTop') {
      return '버릴 조우 카드';
    }
    if (pick.swarm) {
      return MKH.data.traitName(pick.swarm) + ' 적 밑에 무리 카드로 놓을 카드';
    }
    if (pick.toHand) {
      return '손으로 가져올 카드';
    }
    return pick.hollow ? '공허로 따로 둘 카드' : pick.discard ? '버릴 카드' : '게임에서 뺄 카드';
  }

  /* 「장소」(으)로 → 장소 이름을 뺀 뒤 홀로 남는 토씨 · 빈 묶음표. */
  const PLACE_PARTICLE = /「」|^(?:\(으\)로|으로|로|에서|에|을\(를\)|을|를|이\(가\)|은\(는\))(?=\s|$)/g;

  /* 카드 타일 밑의 작은 글: 「단도」 (손 · 비용 1) → 손 · 비용 1. */
  function tileNote({ text, tile }) {
    if (tile && tile.card && text === cardOf(tile.card).name) {
      return '';
    }
    const place = tile && tile.place && rules().placeOf(table(), tile.place);
    return (
      place
        ? text
            .replace('「' + MKH.data.placeName(place) + '」', '')
            .replace(MKH.data.placeName(place), '')
            .replace(PLACE_PARTICLE, '')
            .trim()
        : text
    )
      .replace(/^「[^」]*」(?: —)?\s*/, '')
      .replace(/^\((.*)\)$/, '$1')
      .trim();
  }

  /* 12-23 조사자 타일에도 그 선택지가 하는 일(「피해 1 (2 남음)」 · 「자원 주기 2」)을 — 전에는 이름과 장소만 보여 같은 조사자의 선택지끼리 구별되지 않았다. */
  function whoDoes({ text, tile }) {
    const seat = tile && tile.who && table().seats[tile.who];
    return seat && text.startsWith(seat.name) && text !== seat.name
      ? text.slice(seat.name.length).replace(/^\s*—\s*|^에게\s+|^(?:이|가|와|과)\s+/, '')
      : '';
  }

  /* 12-22: 할 수 있는 선택지가 없거나 손으로 처리한 결정이 띠에 남지 않게 — 고르기 창마다 「건너뛰기」. */
  const SKIP_REF = '|skip';

  /* 12-19 결정 창: 선택지마다 단추 — 할 수 없는 것은 흐리게(누르면 탁자가 까닭을 기록에). 고르는 것은 그 조사자다. */
  /* 12-23 검은 옥좌 앞에: 놓을 칸을 고르는 결정은 창이 아니라 판 위의 그 칸을 바로 누른다(치를 것은 칸에 적힌다). */
  function pickDecideCell(id, seat, entry, choices) {
    const spots = choices.map((choice) => {
      const base = rules().placeOf(table(), choice.cell.place) || { row: 0, col: 0 };
      return { ref: choice.ref, cell: [base.row + choice.cell.down, base.col + choice.cell.right, choice.cell.note] };
    });
    pickSlot(
      MKH.text.josa(seat.name + ': 「' + cardOf(entry.code).name + '」을(를) 놓을 칸을 누르세요.'),
      null,
      spots.map((spot) => spot.cell),
    );
    ui.pick.at = (row, col) => {
      const spot = spots.find((one) => one.cell[0] === row && one.cell[1] === col);
      pickDecide({ id: id + '|' + spot.ref });
    };
  }

  function openDecide(id) {
    const entry = (table().decides || []).find((one) => one.id === id);
    if (!entry) {
      return;
    }
    if (entry.board) {
      openWounds(id, {});
      return;
    }
    const seat = table().seats[entry.seat];
    const pick = entry.pick;
    const what = !pick ? '하나' : pickWhat(pick);
    const choices = rules().decideChoices(table(), entry);
    if (choices.some((choice) => choice.cell)) {
      pickDecideCell(id, seat, entry, choices);
      return;
    }
    /* 12-22: 카드 · 적 · 장소를 고르는 결정은 그림 타일로(12-10 망령 「고르기 창은 이미지를 띄워 주는 식」). */
    if (choices.some((choice) => choice.tile)) {
      openTargets(
        'decidePick',
        entry.code,
        choices
          .filter((choice) => choice.ok)
          .map((choice) =>
            Object.assign(
              { id: id + '|' + choice.ref, note: tileNote(choice), does: whoDoes(choice), text: choice.text },
              choice.tile || { plain: choice.text },
            ),
          )
          .concat({ id: id + SKIP_REF, plain: '건너뛰기 (손으로)' }),
        {
          title: entry.ask || (entry.engage ? '교전할 조사자 고르기' : '고르기'),
          hint: MKH.text.josa(seat.name + '이(가) ' + what + '를 골라요' + (entry.left > 1 ? '(' + entry.left + '번)' : '') + '.') + orderHint(entry),
        },
      );
      return;
    }
    openDialog('sheet', {
      title: cardOf(entry.code).name + (pick ? ' — 고르기' : ' — 결정'),
      code: entry.code,
      note: MKH.text.josa(seat.name + '이(가) ' + what + '를 골라요' + (entry.left > 1 ? '(' + entry.left + '번)' : '') + '.') + orderHint(entry),
      primary: choices.map((choice) => [
        'decidePick',
        choice.text + (choice.ok ? '' : ' (할 수 없어요)'),
        { id: id + '|' + choice.ref, primary: choice.ok },
      ]),
      secondary: [
        ['dialogClose', '나중에'],
        ['decidePick', choices.some((choice) => choice.ok) ? '건너뛰기 (손으로 했어요)' : '건너뛰기 (할 수 있는 것이 없어요)', { id: id + SKIP_REF }],
      ],
    });
  }

  /* 12-23 00:31 망령 「토미 고대 표식 … ui 창 하나에서 해결 할 수 있게」: 도합 치유 · 피해와 공포 옮기기는 창 하나에서 나눈 뒤 「이대로」 한 번.
     나누는 중(draft)은 이 화면에만 두고, 하나만 고르는 것(도합 1)은 누르자마자 끝낸다. */
  function openWounds(id, draft) {
    const board = rules().woundBoard(table(), id, draft);
    if (!board) {
      dialogs().close();
      return;
    }
    ui.wounds = { id, draft };
    const entry = table().decides.find((one) => one.id === id);
    openDialog('wounds', { table: table(), id, board, code: entry.code, who: table().seats[entry.seat].name });
  }

  function stepWounds(data) {
    const { id, draft } = ui.wounds;
    const [row, kind] = data.id.split('|');
    const next = rules().stepWounds(table(), id, draft, row, kind, Number(data.by));
    if (next && rules().woundBoard(table(), id, next).limit === 1) {
      settleWounds(next);
    } else {
      openWounds(id, next || draft);
    }
  }

  function settleWounds(draft) {
    const { id } = ui.wounds;
    const before = decideIds();
    change((next) => rules().settleWounds(next, id, draft) && '');
    if ((table().decides || []).some((one) => one.id === id)) {
      openWounds(id, draft);
    } else if (!openNewDecide(before) && !revealsOpen()) {
      dialogs().close();
    }
  }

  function pickDecide(data) {
    const cut = data.id.indexOf('|');
    const id = data.id.slice(0, cut);
    const before = decideIds();
    const skips = data.id.endsWith(SKIP_REF);
    const falls = rules()
      .fallAsks(table())
      .some((one) => one.id === id);
    change((next) => (skips ? rules().skipDecide(next, id) : rules().chooseDecide(next, id, data.id.slice(cut + 1))) && '');
    if ((table().decides || []).some((one) => one.id === id)) {
      openDecide(id);
    } else if (!openNewDecide(before) && !(falls && openFallAsk()) && !revealsOpen()) {
      dialogs().close();
    }
  }

  /* 12-22: 카드를 내거나 단추를 눌러 새 결정이 생기면 판 위 띠까지 가지 않고 바로 그 창을 연다(이어 고르는 카드도 끊기지 않게). */
  function decideIds() {
    return (table().decides || []).map((one) => one.id);
  }

  function openNewDecide(before) {
    const fresh = (table().decides || []).find((one) => !before.includes(one.id) && one.seat === shownSeat(table()).id);
    if (fresh) {
      afterReveals(() => openDecide(fresh.id));
    }
    return Boolean(fresh);
  }

  /* 12-23 23:16 망령 「테츠오를 먼저 덱으로 섞어버려서 효과에 유의미하게 영향을」: 자산이 쓰러져 반응이 여럿이면 피해 나누기 창을 닫을 때 하나씩 잇달아 묻는다
     — 쓰러진 카드 자신의 것부터, 차례를 바꾸려면 창을 닫고 띠에서. */
  function openFallAsk() {
    const [ask] = rules().fallAsks(table());
    if (ask) {
      afterReveals(() => openDecide(ask.id));
    }
    return Boolean(ask);
  }

  function orderHint(entry) {
    const asks = rules().fallAsks(table());
    const others = asks.some((one) => one.id === entry.id) ? asks.filter((one) => one.code !== entry.code) : [];
    return others.length
      ? ' 다음은 「' + others.map((one) => cardOf(one.code).name).join('」 · 「') + '」 — 그쪽을 먼저 하려면 이 창을 닫고 맵 위 띠에서 고르세요.'
      : '';
  }

  /* 카드 · 단추 · 판정 끝이 고를 거리를 남기면 띠를 누르지 않아도 고르는 창을 바로 연다. */
  function thenDecide(work) {
    const before = decideIds();
    work();
    return openNewDecide(before);
  }

  function offerGuide(current) {
    const stamp = String(current.opened || '');
    if (stamp && localStorage.getItem(GUIDE_SEEN_KEY) !== stamp) {
      localStorage.setItem(GUIDE_SEEN_KEY, stamp);
      openGuide(true);
    }
  }

  /* ── 시나리오 펴기 ── */
  /* 12-23 01:42 망령 「새 캠페인을 열었으면 진행을 새로 만들거나 덮어씌워야지」: 펴기 창에서 고른 대로 진행을 마련해 세션 노트에 올리고 돌려준다
     (새로 · 덮어쓰기 · 이어 적기 — dialogs.js setupPlan). 진행 없이 한 판이면 null. */
  async function preparedRun() {
    const { how, run } = dialogs().setupPlan();
    if (how === 'none' || how === 'on') {
      return run;
    }
    const pick = dialogs().setupPick;
    await MKH.store.load();
    const party = (pick.sheets || []).slice();
    const made =
      how === 'over' ? MKH.campaign.startOver(MKH.store.get('campaigns', run.id), pick.ref, party) : MKH.campaign.freshRun(pick.ref, party);
    await MKH.store.putRun(made);
    return made;
  }

  async function setupGo() {
    ui.opened = true;
    try {
      layTable(await preparedRun());
    } catch (error) {
      MKH.app.status('진행을 만들지 못해 탁자를 펴지 않았어요: ' + error.message);
    }
  }

  function layTable(run) {
    const pick = dialogs().setupPick;
    /* 12-17 04:08 「[난이도=…]」 조건(타오르는 혼돈의 여왕 등 난이도별 캠페인 토큰)은 펴는 난이도를 답으로. */
    const level = (rules().DIFFICULTIES.find(([key]) => key === pick.difficulty) || [])[1];
    const answers = MKH.roomscene.rolled(pick.ref, pick.edition, dialogs().setupAnswers());
    const sheets = MKH.store.list('sheets').filter((sheet) => (pick.sheets || []).includes(sheet.id));
    /* 12-23 02:25: 「[조사자수=1|2]」 조건(나오미의 도움 — 단서 1 또는 2)도 앉는 수를 답으로. */
    const known = { 난이도: level, 조사자수: String(sheets.length) };
    const chosen = MKH.roomscene.pick(pick.ref, pick.edition, Object.assign(known, answers));
    const made = rules().setup(
      Object.assign(chosen, { sheets, run, difficulty: pick.difficulty, manualBag: pick.manualBag, carry: dialogs().setupCarry() }),
    );
    made.opened = Date.now();
    made.run = run ? run.id : '';
    made.answers = answers;
    Object.assign(pick, { run: '', how: '', carry: { how: 'on', keep: {} } });
    ui.openedHere = made.opened;
    host().write(table(), made);
    host().putSpeakers(sheets);
    sayLine(says().line('아컴호러', '「' + chosen.name + '」 탁자를 폈어요.' + (run ? ' (진행 「' + run.name + '」)' : '')));
    ui.shown = '';
    dialogs().close();
    show();
  }

  function toggleSetupSheet(id) {
    const pick = dialogs().setupPick;
    pick.sheets = pick.sheets.includes(id) ? pick.sheets.filter((item) => item !== id) : pick.sheets.concat(id);
  }

  /* 시나리오의 진행 단추: 누른 단추 이름을 채팅에 남긴다(이미 누른 한 번짜리는 남기지 않는다). */
  function pressSceneButton(next, index, told) {
    const helper = next.helpers[index];
    const fresh = !helper.done;
    next.told = told;
    rules().pressSceneButton(next, index);
    delete next.told;
    return fresh ? says().line('시나리오', helper.label) : '';
  }

  /* 12-23 열쇠 의회: 표결에 따라 갈리는 단추는 캠페인 안내의 준비를 끝까지 걸은 표시(누가 찬성했나)를 읽는다. */
  const VOTE_WORD = '표결한 적';

  async function sceneButton(index) {
    if (!table().helpers[index].does.includes(VOTE_WORD)) {
      change((next) => pressSceneButton(next, index));
      return;
    }
    const { data, scene } = (await guideOf(table())) || {};
    const walk = scene && story().walkPrep(table(), data, scene);
    if (!walk || walk.open) {
      MKH.app.status('캠페인 안내의 준비 글에서 아직 안 고른 것이 있어요 — 거기까지 고른 뒤 눌러 주세요.');
      openGuide(false);
      return;
    }
    const known = MKH.campaign.toldHere(MKH.store.get('campaigns', table().run), table().ref);
    change((next) => pressSceneButton(next, index, { lines: known.lines, marks: Object.assign({}, known.marks, walk.marks) }));
  }

  /* ── 캠페인 기록지 ── */
  const BOOK_SAVE_WAIT = 1200;
  let bookTimer = 0;
  let bookEdits = [];

  async function openLogbook() {
    ui.opened = true;
    await flushBook();
    await Promise.all([MKH.logbook.load(), MKH.store.load()]);
    openDialog('logbook', { table: table() });
  }

  function bookFailed(error) {
    MKH.app.status('기록지를 저장하지 못했어요: ' + error.message);
  }

  /* 기록지에서 고친 것: 이 화면에는 바로 보이고, 잠깐 모았다가 새로 받은 진행 문서에 다시 얹어 올린다(그 사이 다른 사람이 고친 것을 덮지 않게). */
  function editBook(edit) {
    queueBook(dialogs().bookPick.run, edit);
    drawBook();
  }

  const drawBook = () => dialogs().open('logbook', { table: table() });

  function queueBook(id, edit) {
    edit(MKH.store.get('campaigns', id));
    bookEdits.push({ id, edit });
    clearTimeout(bookTimer);
    bookTimer = setTimeout(flushBook, BOOK_SAVE_WAIT);
  }

  async function flushBook() {
    const edits = bookEdits;
    bookEdits = [];
    clearTimeout(bookTimer);
    if (!edits.length) {
      return;
    }
    try {
      await MKH.store.load();
      const ids = Array.from(new Set(edits.map((item) => item.id)));
      for (const id of ids) {
        const run = structuredClone(MKH.store.get('campaigns', id));
        edits.filter((item) => item.id === id).forEach((item) => item.edit(run));
        await MKH.store.putRun(run);
      }
    } catch (error) {
      bookFailed(error);
    }
  }

  /* 한 진행에 섞인 앞 캠페인을 새 진행으로 가른다. 새 진행을 먼저 올린다 — 중간에 끊겨도 기록이 사라지지 않게. */
  async function splitBook(camp) {
    await flushBook();
    try {
      await MKH.store.load();
      const run = structuredClone(MKH.store.get('campaigns', dialogs().bookPick.run));
      const made = MKH.campaign.splitCampaign(run, camp);
      await MKH.store.putRun(made);
      await MKH.store.putRun(run);
      MKH.app.status(MKH.text.josa('앞 캠페인을 진행 「' + made.name + '」(으)로 옮겼어요.'));
      dialogs().open('logbook', { table: table() });
    } catch (error) {
      bookFailed(error);
    }
  }

  /* ── 시나리오 끝내기 ── */
  /* 쓰러진 모양 → [육체, 정신] 외상(후퇴는 없음). */
  const DEFEAT_TRAUMA = { body: [1, 0], mind: [0, 1], both: [1, 1] };

  /* 정산 칸의 바탕: 승점으로 센 경험치와, 쓰러진 조사자의 외상 1. */
  function settleBase(xp) {
    const seats = {};
    rules()
      .seatList(table())
      .forEach((seat) => {
        const [body, mind] = DEFEAT_TRAUMA[seat.defeated] || [0, 0];
        /* 12-21: 카드 효과가 적어 둔 외상(seat.trauma — 뒷면 「남은 조사자는 쓰러지고 육체적 외상 1」)을 더한다. */
        const physical = body + ((seat.trauma || {}).physical || 0);
        const mental = mind + ((seat.trauma || {}).mental || 0);
        /* 12-17 05:40: 게임 중에 받은 기본 약점(seat.gained)은 정산 칸의 얻은 카드로 — 시트의 「정산 넣기」가 덱에 넣는다. */
        /* 12-22 「게임이 끝날 때 손에 있으면 외상 · 경험치 -2」 · 「경험치 1을 더 얻는다」. */
        const tally = rules().endTally(table(), seat);
        seats[seat.id] = {
          xp: Math.max(0, xp + tally.xp),
          physical: physical + tally.physical,
          mental: mental + tally.mental,
          cards: (seat.gained || []).slice(),
        };
        if (table().alarmOn) {
          seats[seat.id].alarm = seat.alarm || 0;
        }
        /* 12-22 21:35: 카드 · 뒷면이 「사망」 · 「광기」라고 한 조사자는 그 칸을 미리. */
        if (seat.fate) {
          seats[seat.id].fate = seat.fate;
        }
      });
    return seats;
  }

  /* 막간의 바탕: 아무것도 받지 않은 조사자들. */
  function settleBlank(current = table()) {
    return Object.fromEntries(
      rules()
        .seatList(current)
        .map((seat) => [seat.id, { xp: 0, physical: 0, mental: 0, cards: [] }]),
    );
  }

  /* ── 막간 · 결말 걷기(room/story.js) ── */
  const story = () => MKH.tablestory;

  /* 끝내기 창이 적을 진행 기록의 열쇠(1부 · 2부 …는 장면마다 따로). */
  const endingKey = (pick) => (pick.scene ? story().recordKey(pick.data, table().scen, pick.scene) : table().scen);

  /* 기록지에 적힐 이름 — 부로 나뉜 시나리오는 그 부의 이름으로. */
  function endingName(pick, current) {
    return endingKey(pick) === current.scen ? current.name : pick.data.scenes[pick.scene].name;
  }

  /* 끝내기 창에서 고른 결말을 지금 답까지 걷는다. 오리지널 시나리오의 결말은 줄이 이미 정해져 있다. */
  function walkEnding(pick, found, base) {
    if (found.lines) {
      const told = found.story ? [{ kind: 'story', text: found.story }] : [];
      return { nodes: told.concat({ kind: 'did', lines: found.lines }), lines: found.lines, open: 0, marks: {} };
    }
    const run = MKH.store.get('campaigns', pick.run);
    const marks = Object.assign({}, (pick.prep || {}).marks, story().asideMarks(table()));
    const ctx = story().contextOf(table(), { run, data: pick.data, skip: endingKey(pick), playing: true, base, xp: pick.xp, marks });
    return MKH.guiderun.play(pick.data, pick.scene, found.id, ctx, Object.assign(rules().endingAnswers(table()), pick.answers));
  }

  /* 12-14 망령 「시나리오마다 있는 선택지들은 자동화 다 되있어?」 → 「계속 계속 해」 · 12-23 01:59 「이런 케이스들 다 검토해」:
     결말을 고른다 — 정산 칸을 바탕부터 다시 세고 그 결말을 걸은 결과를 더한다(그 뒤에 손으로 고친 것은 결말 · 답을 다시 고르기 전까지 남는다).
     진행 기록 칸은 손대지 않은 동안만 「고른 것 · 기록지에 적을 것」으로 채운다. 고르는 것은 사람이다 — 탁자는 결말을 정하지 않는다. */
  function pickResolution(name) {
    const pick = dialogs().finishPick;
    const found = (pick.options || []).find((option) => option.name === name);
    /* 결말을 바꾸면 물음의 답은 비운다(같은 결말에서 답만 고를 때는 그대로). */
    pick.answers = pick.resolution === name ? pick.answers || {} : {};
    pick.resolution = name;
    pick.seats = settleBase(pick.xp);
    pick.walk = found ? walkEnding(pick, found, structuredClone(pick.seats)) : null;
    settleWalk(pick, name);
  }

  /* 걸은 결과(pick.walk)를 정산 칸 · 기록지 · 주머니에. */
  function settleWalk(pick, name) {
    const walk = pick.walk || { lines: [], marks: {} };
    const made = story().outcome((pick.interlude && pick.forTable) || table(), walk.lines, pick.seats);
    const played = pick.interlude ? [] : (table().logNotes || []).concat(rules().endNotes(table()));
    const glyphs = pick.interlude ? [] : rules().glyphLines(table());
    pick.lines = made.lines.concat(glyphs);
    /* 준비 · 시나리오 도중의 막간 · 카드가 켠 안쪽 표시도 같이 — 다음 막간 · 결말이 읽는다. */
    pick.marks = Object.assign({}, pick.interlude ? {} : Object.assign({}, (pick.prep || {}).marks, story().asideMarks(table())), walk.marks);
    pick.bag = finishBag(pick, made.bag);
    pick.bagBook = finishBook(pick, made.bag, name);
    /* 12-21: 게임 중 카드가 적어 둔 기록지 줄(table.logNotes — 세팅 일 「기록지 적기」)도 같이. */
    pick.logged = Array.from(
      new Set(
        played.concat(
          made.logged,
          glyphs.map((line) => line.text),
        ),
      ),
    );
    const notes = [pick.chosen ? '고른 것: ' + pick.chosen : '', pick.logged.length ? '기록지: ' + pick.logged.join(' · ') : '']
      .filter(Boolean)
      .join('\n');
    if (!pick.notes || pick.notes === pick.autoNotes) {
      pick.notes = notes;
    }
    pick.autoNotes = notes;
  }

  /* 12-17 03:51 캠페인 주머니 변화: 이 탁자에서 「캠페인이 끝날 때까지」 넣고 뺀 것(준비 · 주머니 창 — table.campaignBag) + 결말의 주머니 줄 →
     진행 기록 log[시나리오].bag. 다음 시나리오를 펼 때 난이도 주머니에 더한다(state.js bagOf). */
  function finishBag(pick, ending) {
    const changes = Object.assign({}, pick.interlude ? {} : table().campaignBag || {});
    Object.entries(ending).forEach(([token, by]) => (changes[token] = (changes[token] || 0) + by));
    return Object.fromEntries(Object.entries(changes).filter(([, by]) => by));
  }

  /* 12-23 01:39 진행에 같이 적을 토큰 내역: 탁자가 적어 둔 것 가운데 「캠페인이 끝날 때까지」의 것 + 결말 · 막간의 주머니 줄(까닭 = 그 결말의 이름). */
  function finishBook(pick, ending, name) {
    const played = pick.interlude ? [] : (table().bagBook || []).filter((line) => line.camp);
    return played.concat(Object.entries(ending).map(([token, by]) => ({ token, by, why: (name || '결말') + '에서', at: Date.now() })));
  }

  /* ── 막간(12-17 04:33 망령 「막간 진행 시켜」) ── */
  /* 탁자 메뉴의 「막간 진행」: 이 캠페인의 막간 목록(이 시나리오 바로 뒤의 것을 맨 위에). */
  async function openInterludeList() {
    const { folder, interludes } = await story()
      .placeOf(table().ref)
      .catch(() => ({ interludes: [] }));
    const data = folder && (await story().load(folder));
    if (!interludes.length) {
      MKH.app.status('이 시나리오의 캠페인에는 탁자가 아는 막간이 없어요.');
      return;
    }
    const after = (item) => story().isAfter(item, table(), data);
    const asides = story().asidesOf(data, table(), MKH.store.get('campaigns', table().run));
    const entries = asides.some((item) => item.entry) ? [['entryList', '캠페인 안내의 항목 읽기(서고 · 회상)…']] : [];
    const middle = asides
      .filter((item) => !item.entry)
      .map((item) => ['midOpen', '이 시나리오 도중 — ' + item.name + ((table().asides || {})[item.id] ? ' (마침)' : ''), { id: item.id }]);
    const ordered = interludes.filter(after).concat(interludes.filter((item) => !after(item)));
    openDialog('sheet', {
      title: '막간 진행',
      code: '',
      note: '진행할 막간을 골라 주세요. 「이 시나리오 뒤」가 지금 탁자의 시나리오 바로 다음 막간이에요.',
      primary: entries.concat(
        middle,
        ordered.map((item) => ['interludeOpen', (after(item) ? '이 시나리오 뒤 — ' : '') + item.name, { id: item.id, primary: after(item) }]),
      ),
      secondary: [['dialogClose', '닫기']],
    });
  }

  /* 12-17 04:45 망령 「막간 진행은 다 같이 볼 수 있어야 해. 탁자 보드에 ui를 띄워 둬」: 막간을 열면 탁자에 적는다
     (table.interlude = { id, folder, name, run, answers, done, before }) — 모두의 판 위에 막간 칸(dialogs.js interludeBoardHtml), 답 · 진행 · 그만두기도 탁자에. */
  async function openInterlude(id, campaign = '') {
    const { folder, interludes } = await story()
      .placeOf(table().ref, campaign)
      .catch(() => ({ interludes: [] }));
    const item = interludes.find((one) => one.id === id);
    if (!item) {
      MKH.app.status('막간 자료를 받지 못했어요.');
      return;
    }
    await story().load(folder);
    ui.interludeFold = false;
    ui.pairTab = '';
    dialogs().close();
    const run = liveRun() || dialogs().finishPick.run || (MKH.store.list('campaigns')[0] || {}).id || '';
    change((next) => {
      delete next.atlas;
      next.interlude = { id, folder, name: item.name, before: item.before, run, answers: {}, done: false };
    });
    sayLine(says().line('막간', '「' + item.name + '」을(를) 판 위에 폈어요 — 다 같이 읽고 골라요.'));
    toInterlude();
  }

  /* 휴대폰 폭에서는 판이 한참 아래라 연 사람의 화면을 막간 칸으로. */
  function toInterlude() {
    const board = root().querySelector('.interboard');
    if (board) {
      board.scrollIntoView({ block: 'start' });
    }
  }

  /* 막간 칸에서 아직 안 고른 첫 물음으로 굴리고 잠깐 밝힌다. */
  function askGo() {
    const spot = Array.from(root().querySelectorAll('.interboard [data-wait]')).find((part) => part.getClientRects().length);
    if (spot) {
      spot.scrollIntoView({ block: 'center' });
      spot.classList.add('lit');
      setTimeout(() => spot.classList.remove('lit'), 1600);
    }
  }

  /* 이 시나리오에서 읽을 수 있는 안내의 항목들(서고 · 회상) — 카드가 여는 것을 손으로도. 지금 보는 자리의 조사자가 읽는다. */
  function openEntryList() {
    const { data } = story().readyFor(table().ref) || {};
    const rows = data ? story().asidesOf(data, table(), MKH.store.get('campaigns', table().run)) : [];
    const done = table().asides || {};
    openDialog('sheet', {
      title: '캠페인 안내의 항목 읽기',
      code: '',
      note: '카드가 읽으라고 한 항목을 골라 주세요. 아직 안 나온 항목은 열지 않는 편이 좋아요(이야기가 들어 있어요).',
      primary: rows
        .filter((item) => item.entry)
        .map((item) => ['midOpen', item.name.replace(/:.*$/, '') + (done[item.id] ? ' (읽음)' : ''), { id: item.id }]),
      secondary: [['dialogClose', '닫기']],
    });
  }

  /* 시나리오 도중의 막간(room/story.js walkAside) — 메뉴에서 손으로 여는 길. 뒷면이 여는 길은 세팅 일 「중간 막간 …」(state 079999_zzasides). */
  function openMiddle(id) {
    ui.interludeFold = false;
    dialogs().close();
    change((next) => rules().beginAside(next, id, (shownSeat(table()) || {}).id));
    toInterlude();
  }

  /* 도중의 막간 칸. 자료를 아직 안 받은 화면이면 받고 다시 그린다. */
  function middleBoard(current) {
    const asked = current.interlude;
    const found = story().readyFor(current.ref);
    if (!found) {
      story()
        .placeOf(current.ref)
        .then(({ folder }) => folder && story().load(folder))
        .then(show, () => MKH.app.status('막간 자료를 받지 못했어요.'));
      return dialogs().interludeWaitHtml({ name: '시나리오 막간', folder: 'index' });
    }
    const row =
      found.data &&
      story()
        .asidesOf(found.data, current, MKH.store.get('campaigns', current.run))
        .find((one) => one.id === asked.aside);
    if (!row) {
      return dialogs().interludeWaitHtml({ name: '캠페인 안내', missing: true });
    }
    return dialogs().middleBoardHtml(current, row, story().walkAside(current, found.data), found.data, Boolean(ui.interludeFold));
  }

  /* 「이야기를 마치고 계속하기」: 이어 둔 진행이 있으면 거기 적고(경험치 · 외상 · 카드 · 기록지), 카드 · 외상 · 주머니와 이어지는 자동 처리는 이 탁자에.
     주머니 줄은 진행에 적지 않는다 — 탁자의 「캠페인이 끝날 때까지」 몫(table.campaignBag)으로 들어가 시나리오를 끝낼 때 같이 적힌다. */
  async function writeMiddle() {
    const asked = table().interlude;
    const { data } = story().readyFor(table().ref) || {};
    if (!asked || !data) {
      return;
    }
    const run = liveRun();
    const scene = story().sceneOf(data, table(), MKH.store.get('campaigns', run));
    const { name } = story()
      .asidesOf(data, table(), MKH.store.get('campaigns', run))
      .find((one) => one.id === asked.aside);
    const walk = story().walkAside(table(), data);
    const { bag } = story().outcome(table(), walk.lines, settleBlank());
    const lost = walk.lines.filter((line) => line.kind === 'person' && line.status === 'eliminated').map((line) => line.code);
    let rows = settleBlank();
    if (run) {
      const lines = walk.lines.filter((line) => line.kind !== 'bag');
      await writeStory({ id: scene, aside: asked.aside, nth: asked.nth, name }, run, Object.assign({}, walk, { lines }));
      if (!dialogs().finishPick.done) {
        return;
      }
      rows = dialogs().finishPick.seats;
    } else {
      story().outcome(table(), walk.lines, rows);
    }
    dialogs().close();
    change((next) => {
      rules().endAside(next, asked.aside, { name, bag, rows, lost, marks: walk.marks, trail: walk.trail, answers: asked.answers });
      return says().line('막간', '「' + name + '」을(를) 마치고 게임을 이어 가요.');
    });
  }

  /* 막간을 지금 답까지 걷는다. */
  function walkInterlude(current, data) {
    const asked = current.interlude;
    const run = MKH.store.get('campaigns', asked.run);
    const ctx = story().contextOf(current, { run, data, skip: story().entryKey(asked), trip: asked.trip });
    return MKH.guiderun.play(data, asked.id, '', ctx, asked.answers);
  }

  /* 꿈을 먹는 자의 두 갈래를 함께 하는 진행이면 막간 하나에 두 갈래를 같이 편다(room/storypair.js). */
  const pairOf = ({ interlude, ref }) => MKH.storypair.isPair(interlude.id, ref, MKH.store.get('campaigns', interlude.run));

  function pairBoard(current) {
    if (!MKH.storypair.ready()) {
      MKH.storypair.load().then(show, () => MKH.app.status('막간 자료를 받지 못했어요.'));
      return dialogs().interludeWaitHtml(current.interlude);
    }
    return dialogs().pairBoardHtml(current, MKH.storypair.walk(current), { folded: Boolean(ui.interludeFold), tab: ui.pairTab });
  }

  async function writePair(asked) {
    for (const half of MKH.storypair.walk(table())) {
      await writeStory(Object.assign({}, asked, { side: half.side }), asked.run, half.walk, half.table);
      if (!dialogs().finishPick.done) {
        return;
      }
    }
    dialogs().close();
    change((after) => (after.interlude = Object.assign({}, after.interlude, { done: true })));
  }

  function interludeBoard(current) {
    const asked = current.interlude;
    if (!asked) {
      return '';
    }
    if (asked.aside) {
      return middleBoard(current);
    }
    if (!asked.done && pairOf(current)) {
      return pairBoard(current);
    }
    /* 12-23 전에 편 막간(folder 가 없다)은 그만두고 다시 열게 한다. */
    const data = asked.folder && story().ready(asked.folder);
    if (data) {
      return dialogs().interludeBoardHtml(current, asked.done ? null : walkInterlude(current, data), data, Boolean(ui.interludeFold));
    }
    if (asked.folder) {
      story()
        .load(asked.folder)
        .then(show, () => MKH.app.status('막간 자료를 받지 못했어요.'));
    }
    return dialogs().interludeWaitHtml(asked);
  }

  /* 막간(또는 시나리오 준비) 하나를 진행에 적는다. 끝나면 finishPick.done. */
  async function writeStory(interlude, run, walk, forTable = null) {
    const pick = dialogs().finishPick;
    Object.assign(pick, {
      xp: 0,
      forTable,
      seats: settleBlank(forTable || table()),
      walk,
      chosen: '',
      notes: '',
      autoNotes: '',
      resolution: interlude.name,
      done: false,
      run,
      interlude,
    });
    settleWalk(pick, interlude.name);
    await finishGo();
  }

  /* 판 위 막간 칸의 「진행에 적기」: 끝내기 창과 같은 길(정산 · 기록지 · 주머니 → 진행 기록 「막간:<id>」)로 적고, 탁자에 「적었다」를 남긴다. */
  async function writeInterlude() {
    const asked = table().interlude;
    const data = asked && story().ready(asked.folder);
    if (!data) {
      return;
    }
    if (asked.trip) {
      await writeTrip(asked, walkInterlude(table(), data));
      return;
    }
    if (pairOf(table())) {
      await writePair(asked);
      return;
    }
    const pick = dialogs().finishPick;
    await writeStory(asked, asked.run, walkInterlude(table(), data));
    dialogs().close();
    if (pick.done) {
      const next = story().nextOf(data, story().nextScene(pick.lines));
      change((after) => {
        after.interlude = Object.assign({}, after.interlude, { done: true }, next ? { next } : {});
      });
    }
  }

  /* 끝내기 창의 얻은 카드 딱지: 누르면 다음 조사자에게 넘긴다(끝까지 가면 아무도 안 받는다). */
  function finishCard(data) {
    const [code, seatId] = data.id.split('|');
    const { seats } = dialogs().finishPick;
    const ids = Object.keys(seats);
    const from = seats[seatId].cards;
    from.splice(from.indexOf(code), 1);
    const to = seats[ids[ids.indexOf(seatId) + 1]];
    if (to) {
      to.cards = (to.cards || []).concat(code);
    }
    openDialog('finish', { table: table() });
  }

  /* 막간 · 결말 · 준비의 답 하나(room/story.js 의 단추): 끝내기 창이 열려 있으면 그 결말의 답, 캠페인 안내 창이면 준비의 답(탁자에), 아니면 판 위 막간의 답(탁자에 적어 모두에게 보인다). */
  /* 어느 배낭을 채울지(room/packview.js)는 이 화면에서만 — 탁자는 그대로 두고 다시 그린다. */
  function packPick(data) {
    MKH.packview.choose(data.id);
    if (dialogs().openKind() === 'finish') {
      openDialog('finish', { table: table() });
    } else if (dialogs().openKind() === 'guide') {
      openGuide(true);
    } else {
      show();
    }
  }

  /* 누가 어떤 탐험 물자를 가졌나 — 고치는 것은 기록지에서. */
  async function openPacks() {
    await MKH.store.load();
    await MKH.tablejudge.need(table().ref, () => {});
    openDialog('sheet', {
      title: '배낭',
      body: MKH.packview.bagsHtml(table(), rules().packsOf(table()) || {}),
      secondary: [['logbookOpen', '기록지에서 고치기']],
    });
  }

  function storyAnswer(data) {
    if (dialogs().openKind() === 'finish') {
      const pick = dialogs().finishPick;
      pick.answers = story().press(pick.answers, data);
      pickResolution(pick.resolution);
      openDialog('finish', { table: table() });
      return;
    }
    if (dialogs().openKind() === 'guide') {
      change((next) => {
        next.prep = Object.assign({}, next.prep, { answers: story().press((next.prep || {}).answers, data) });
      });
      openGuide(true);
      return;
    }
    change((next) => {
      next.interlude = Object.assign({}, next.interlude, { answers: story().press(next.interlude.answers, data) });
    });
  }

  /* 끝낼 장면을 탁자에 적어 둔다 — 적고 난 뒤에 「아직 안 끝낸 첫 장면」이 다음 부로 넘어가지 않게. */
  function rememberPart(data, scene) {
    if (story().recordKey(data, table().ref, scene) !== table().ref && table().part !== scene) {
      change((next) => {
        next.part = scene;
      });
    }
  }

  async function openFinish() {
    const xp = rules().victoryPoints(table());
    const own = MKH.roomscene.customResolutions(table().scen);
    const { folder, interludes } = own ? { interludes: [] } : await story().placeOf(table().ref);
    const data = folder ? await story().load(folder) : { scenes: {} };
    const run = liveRun() || dialogs().finishPick.run || (MKH.store.list('campaigns')[0] || {}).id || '';
    const scene = story().sceneOf(data, table(), MKH.store.get('campaigns', run));
    rememberPart(data, scene);
    /* 12-14 뒷면 고르기: 판에서 고른 결말 · 선택지를 미리 채워 둔다(고칠 수 있다). */
    Object.assign(dialogs().finishPick, {
      run,
      xp,
      data,
      scene,
      prep: scene ? story().walkPrep(table(), data, scene) : null,
      options: own || story().resolutionsOf(data, scene, story().isReturn(table())),
      chosen: (table().choices || []).join(' / '),
      notes: '',
      autoNotes: '',
      answers: {},
      resolution: '',
      done: false,
      interlude: null,
      told: false,
      interludes: story()
        .linear(interludes, data)
        .filter((item) => story().isAfter(item, table(), data)),
    });
    pickResolution(table().resolution || '');
    openDialog('finish', { table: table() });
  }

  /* 정산 칸 하나를 − + 한다. key = xp · physical · mental */
  function stepSettle(key, data) {
    const row = dialogs().finishPick.seats[data.id];
    row[key] = step(row[key], data.by);
    openDialog('finish', { table: table() });
  }

  /* 12-10 미스캐토닉 박물관 2인 시험: 「다른 시나리오 펴기」가 늘 시트 전부를 골라 둬서 다섯 명을 하나씩 빼야 했다 —
     처음 여는 창은 지금 탁자의 조사자 · 난이도로 고른 채 연다(창에서 고른 것은 그대로 남는다). */
  function openSetup() {
    const pick = dialogs().setupPick;
    const current = table();
    if (!pick.sheets && current && current.order.length) {
      Object.assign(pick, { sheets: current.order.slice(), difficulty: current.difficulty || pick.difficulty });
    }
    pick.here = liveRun();
    openDialog('setup');
  }

  /* 이 탁자가 이어 둔 진행의 id(진행이 지워졌거나 없이 폈으면 ''). */
  function liveRun() {
    const id = (table() || {}).run || '';
    return id && MKH.store.get('campaigns', id) ? id : '';
  }

  const SETUP_SEATS = 4;
  /* 다음 시나리오에 앉힐 시트: 지금 탁자의 조사자. 꿈을 먹는 자의 다른 갈래로 건너가면 그 갈래를 하던 조사자들,
     처음 건너가는 것이면 지금 탁자에 없는 시트들(네 명까지일 때만 — 아니면 고르게 비워 둔다). */
  function sheetsFor(reference, current) {
    const side = MKH.twoways.sideOf(reference);
    if (!side || !MKH.twoways.sideOf(current.ref) || side === MKH.twoways.sideOf(current.ref)) {
      return current.order.slice();
    }
    const last = MKH.twoways.lastSeats(MKH.store.get('campaigns', dialogs().finishPick.run), side).map(([id]) => id);
    const rest = MKH.store
      .list('sheets')
      .map((sheet) => sheet.id)
      .filter((id) => !current.order.includes(id));
    return last.length ? last : rest.length <= SETUP_SEATS ? rest : [];
  }

  /* 다음 시나리오: 세션 노트의 시트를 다시 받아(정산 · 덱 고친 것) 펴기 창을 그 시나리오 · 같은 진행 · 같은 난이도 · 같은 조사자로 연다. */
  async function finishNext(data) {
    const current = table();
    ui.opened = true;
    await MKH.store.load();
    /* 여러 부로 하는 시나리오의 몇 번째 부인지는 「질문 부」의 그 차례 답. */
    const parts = MKH.roomscene.questions(data.id, 'base').find((ask) => ask.key === '부');
    const part = parts && parts.answers[Number(data.part)];
    Object.assign(dialogs().setupPick, {
      ref: data.id,
      query: '',
      answers: part ? { 부: part } : {},
      carry: { how: 'on', keep: {} },
      run: dialogs().finishPick.run,
      difficulty: current.difficulty,
      sheets: sheetsFor(data.id, current),
    });
    openDialog('setup');
  }

  /* 기록지 「다음에 할 일」(js/vale.js — 헴록 베일)을 누른 것: 막간이면 판 위에, 시나리오면 펴기 창으로. */
  async function valeGo(data) {
    const made = await story().load(MKH.vale.FOLDER);
    const next = story().nextOf(made, data.id);
    dialogs().finishPick.run = dialogs().bookPick.run;
    if (next.interlude) {
      await openInterlude(next.id, MKH.vale.FOLDER);
    } else {
      await finishNext({ id: next.ref, part: next.part });
    }
  }

  /* 진행 문서를 지금 다시 받아(그 사이 세션 노트에서 고친 것을 덮지 않게) 이 시나리오의 기록만 바꿔 올린다. */
  async function finishGo() {
    const pick = Object.assign({}, dialogs().finishPick);
    /* 두 갈래를 함께 걷는 막간은 저쪽 갈래의 조사자 · 캠페인으로도 한 번 적는다(forTable — room/storypair.js). */
    const current = (pick.interlude && pick.forTable) || table();
    const settle = {};
    Object.entries(pick.seats)
      .filter(([id]) => current.seats[id])
      /* 막간은 받은 것이 있는 조사자만(경험치 +0 정산이 세션 노트에 쌓이지 않게). */
      .filter(
        ([, row]) =>
          !pick.interlude ||
          row.xp ||
          row.physical ||
          row.mental ||
          (row.cards || []).length ||
          (row.drop || []).concat(row.dropOne || []).length ||
          row.fate,
      )
      .forEach(([id, row]) => (settle[id] = Object.assign({ name: current.seats[id].name }, row)));
    const entry = {
      done: true,
      at: Date.now(),
      name: pick.interlude ? pick.interlude.name : endingName(pick, current),
      xp: pick.xp,
      marks: pick.marks || {},
      next: story().nextScene(pick.lines || []),
      skip: story().skipScenes(pick.lines || []),
      resolution: pick.resolution,
      notes: pick.notes,
      logged: pick.logged || [],
      bag: pick.bag || {},
      bagBook: pick.bagBook || [],
      camp: MKH.campaign.campaignHere(MKH.store.get('campaigns', pick.run), current.scen),
      used: pick.interlude ? [] : current.campaignUsed || [],
      settle,
    };
    ui.opened = true;
    try {
      await Promise.all([MKH.logbook.load(), MKH.store.load()]);
      const run = structuredClone(MKH.store.get('campaigns', pick.run));
      const key = pick.interlude ? story().entryKey(pick.interlude) : endingKey(pick);
      entry.placed = MKH.logbook.record(
        run,
        entry.camp,
        (pick.interlude ? [] : rules().packLines(current)).concat(pick.lines || [], pick.interlude ? [] : rules().crossLines(current)),
      );
      MKH.logbook.addCounts(run, entry.camp, pick.interlude ? {} : current.logCounts);
      run.log = Object.assign({}, run.log, { [key]: Object.assign({}, (run.log || {})[key], entry) });
      await MKH.store.putRun(run);
      const result = pick.interlude
        ? '「' + pick.interlude.name + '」' + (pick.interlude.side ? ' ' + MKH.twoways.SIDES[pick.interlude.side].name + ' 쪽' : '')
        : '「' + current.name + '」 — 경험치 ' + pick.xp + (pick.resolution ? ' · ' + pick.resolution : '');
      sayLine(says().line(pick.interlude ? '막간' : '시나리오 끝', result + ' (진행 「' + run.name + '」에 적음)'));
      dialogs().finishPick.done = true;
      if (!pick.interlude) {
        openDialog('finish', { table: current });
      }
    } catch (error) {
      MKH.app.status('진행에 적지 못했어요: ' + error.message);
    }
  }

  function drawToken(next) {
    const token = rules().drawToken(next);
    if (!token) {
      MKH.app.status('주머니가 비었어요.');
      return '';
    }
    return next.test ? says().test(next) : says().token(token);
  }

  /* 12-09 09:12 망령 「조우덱은 여러 장 뽑아서 늘어놓을 수 있어야 되고 드래그로 버린 더미로 보낼 수 있으면」: 한 장씩 뽑아도 공개한 줄에 쌓인다(전에는 새로 뽑으면 앞의 것이 사라졌다).
     줄에서 치우는 것은 버린 더미로 끌거나 「치우기」, 그리고 단계가 넘어갈 때. 채팅에는 방금 뽑은 카드(급증으로 더 뽑은 것까지)만 알린다. */
  function drawEncounter(next) {
    return says().drawn(next, rules().drawEncounter(next, actor(next), true));
  }

  /* 12-14 뒷면 고르기: 고를 것이 걸려 있으면(table.flipChoice) 그 창을 연다 — 창만 열고 탁자는 안 바꾼다. 선택지 단추의 글은 카드 뒷면의 선택지 줄.
     「나중에」는 걸린 것을 거둔다(주요사건 · 주요목적 창의 「뒷면에서 고르기」로 다시 연다). */
  function offerFlip() {
    const code = table().flipChoice;
    if (!code) {
      return;
    }
    const options = MKH.auto.flipChoices(code);
    const labels = rules().flipLabels(code);
    ui.focus = { reopen: offerFlip };
    openDialog('sheet', {
      title: cardOf(code).name + ' — 뒷면에서 하나 고르기',
      code,
      sideways: true,
      textSide: 'back',
      note: '다 같이 정한 뒤 눌러 주세요. 탁자는 고른 것을 기록하고, 결말로 가는 선택지는 결말을 적어 둬요. 그 밖의 일은 뒷면 글대로 손으로 해요.',
      primary: options.map((option, at) => [
        'flipChoose',
        labels[at] + (option.resolution ? ' → 결말 ' + option.resolution : ''),
        { id: String(at), primary: true },
      ]),
      secondary: [
        ['zoomBack', '뒷면 크게 보기', { id: code }],
        ['flipLater', '나중에'],
      ],
    });
  }

  /* 12-14 뒷면 맡기기(구문 「넘기면 맡기기: …」): 방금 넘긴 카드가 따로 둔 카드를 누구에게 맡기라고 하면 그 「누구에게 줄까요?」 창을 연다.
     안 고르고 닫아도 된다 — 따로 둔 카드에서 그 카드를 눌러 언제든 준다. 뒷면 고르기가 같이 걸려 있으면 그 창이 먼저다. */
  function offerGive(flipped) {
    const current = table();
    /* 마지막 장이라 안 넘어갔으면(그 카드가 아직 맨 위) 묻지 않는다. */
    const moved = !flipped || ![current.agenda, current.act].some((deck) => deck.codes[deck.at] === flipped);
    const index = moved
      ? MKH.auto
          .flipGives(flipped)
          .concat(current.giveAsk || [])
          .map((card) => current.aside.indexOf(card))
          .find((at) => at >= 0)
      : undefined;
    if (index !== undefined && !current.flipChoice) {
      ACTIONS.asideGiveOpen({ id: String(index) });
    }
  }

  function flipLine(next, optionIndex) {
    const code = next.flipChoice;
    return rules().chooseFlip(next, optionIndex) ? says().line('선택', (next.choices || []).slice(-1)[0] || cardOf(code).name) : '';
  }

  /* 방금 뽑은(줄의 마지막) 카드가 고르는 폭로이고 아직 안 골랐으면 그 카드 창을 연다 — 창만 열고 탁자는 안 바꾼다. */
  function offerChoice() {
    const shown = rules().shownList(table());
    const last = shown[shown.length - 1];
    if (last && !last.revealed && MKH.auto.revealChoices(last.code).length) {
      afterReveals(() => openShownCard(shown.length - 1));
    }
  }

  /* 차례를 끝낸다. 차례 끝에 처리할 강제 효과가 있으면(state.js turnEndReminders) 그 알림을 채팅에도 남긴다 — 탁자 기록은 접혀 있어 지나치기 쉽다(12-14). */
  function endTurnLine(next, seat) {
    const before = next.logN || 0;
    rules().endTurn(next, seat);
    const notes = next.log.slice(0, (next.logN || 0) - before).filter((entry) => entry.includes('알림 —'));
    return notes.length ? says().line('알림', notes.map((entry) => entry.replace(/^.*?알림 — /, '')).join(' / ')) : '';
  }

  /* 고르는 폭로의 선택지 단추 하나. 단서를 내는 선택지인데 가진 단서가 모자라면 그렇다고 적고 흐리게(눌러도 못 고른다 — state.js chooseReveal). */
  function choiceButton(option, at, seat) {
    const short = rules().cannotPay(seat, option);
    const label = option.manual
      ? '다른 선택지 — 손으로'
      : MKH.auto.optionWords(option.text, (code) => cardOf(code).name) + (short ? ' (낼 것이 모자라요)' : '');
    return ['shownChoose', label, { id: String(at), primary: !option.manual && !short }];
  }

  /* 공개한 조우 카드를 눌렀을 때: 크게 보기와, 재앙이면 뽑은 조사자의 위협 영역에 놓기. */
  function openShownCard(index) {
    const item = rules().shownList(table())[index];
    const seat = table().seats[item.seat];
    const toThreat =
      seat && cardOf(item.code).type_code === 'treachery' ? [['shownThreat', seat.name + '의 위협 영역에 놓기', { primary: true }]] : [];
    const reveal =
      seat && MKH.auto.reveal(item.code).length ? [['shownReveal', item.revealed ? '폭로 다시 처리' : '폭로 처리', { primary: !item.revealed }]] : [];
    const toSide =
      cardOf(item.code).type_code === 'treachery'
        ? [
            ['shownThread', '주요사건에 붙이기', { id: 'agenda' }],
            ['shownThread', '주요목적에 붙이기', { id: 'act' }],
            ['shownAgendaSide', '주요사건 옆에 놓기'],
          ]
        : [];
    const toCard = MKH.auto.attachTarget(item.code)
      ? [['shownAttachOpen', (MKH.auto.attachTarget(item.code) === '적' ? '적' : '자산') + '에 붙이기', { primary: true }]]
      : [];
    /* 12-14 망령 「계속 할거 해」: 고르는 폭로 — 선택지마다 단추(못 읽은 선택지는 「다른 선택지 — 손으로」). 고르는 것은 사람이다. */
    const choices = seat && !item.revealed ? MKH.auto.revealChoices(item.code).map((option, at) => choiceButton(option, at, seat)) : [];
    ui.focus = { index };
    openDialog('sheet', {
      title: cardOf(item.code).name,
      code: item.code,
      note: choices.length ? '하나를 골라 주세요. 단추가 없는 선택지는 「다른 선택지 — 손으로」를 누르고 카드 글대로 해요.' : '',
      primary: choices.concat(reveal, toCard, toThreat, findButtons([item.code], cardOf(item.code).type_code === 'story' ? [item.code] : [])),
      secondary: toSide.concat(item.held ? [['shownMove', '옮기기… (탈것 · 자산에 붙이기 · 장소로 · 따로 두기 …)']] : [], [
        ['zoom', '크게 보기', { id: item.code }],
      ]),
    });
  }

  function nextPhase(next) {
    rules().nextPhase(next);
    return says().phase(next);
  }

  function startTest(kind, targetUid) {
    changeActor((seat, next) => rules().startTest(next, seat, kind, targetUid));
  }

  /* 손에서 내고 채팅에 알린다. */
  function playCard(next, seat, pay, target = '', index = ui.focus.index) {
    const code = seat.hand[index];
    const barred = rules().playWhy(next, seat, code);
    rules().playCard(next, seat, index, pay, target);
    return barred ? '' : says().card('카드 플레이', seat, code, pay ? '자원 ' + pay : '');
  }

  /* 소진(사용)하면 채팅에 알리고, 준비시키는 것은 조용히. */
  function exhaustCard(next, id) {
    const item = itemOf(next, id);
    item.exhausted = !item.exhausted;
    return item.exhausted ? says().card('카드 사용', shownSeat(next), item.code, '소진') : '';
  }

  function defeatEnemy(next) {
    const code = focusEnemy(next).code;
    rules().defeatEnemy(next, ui.focus.uid);
    return says().card('격파', actor(next), code, '', 'enemy');
  }

  function focusEnemy(next) {
    return next.enemies.find((item) => item.uid === ui.focus.uid);
  }

  function focusPlace(next) {
    return rules().placeOf(next, ui.focus.uid);
  }

  /* 장소에 붙은 카드 위의 단서 · 자원(협상 카드 — 콘스탄스 듀메인 · 마리아 드실바 …). 번호로만 놓인 카드는 { code } 로 바꿔 얹는다. */
  function attachedCount(next, kind, by) {
    const loose = ui.focus.host
      ? rules().attachedOn(rules().cardHost(next, ui.focus.host), ui.focus.attached)
      : ui.focus.side
        ? (next.agendaSide || []).find((item) => item.uid === ui.focus.side)
        : ui.focus.threadCard && (rules().threadAttached(next, ui.focus.threadCard) || {}).item;
    if (loose) {
      loose[kind] = step(loose[kind] || 0, by);
      return;
    }
    const place = focusPlace(next);
    const index = ui.focus.attached;
    if (!place || !(place.attach || [])[index]) {
      return;
    }
    if (typeof place.attach[index] === 'string') {
      place.attach[index] = { code: place.attach[index] };
    }
    place.attach[index][kind] = step(place.attach[index][kind] || 0, by);
  }

  /* 동작 창에 떠 있는 플레이 · 위협 영역의 카드. */
  function focusItem(next) {
    return rules().zoneItem(shownSeat(next), ui.focus.zone, ui.focus.uid);
  }

  const SEAT_CARD = 'seat';

  /* id 'seat' = 조사자 카드(판정 띠의 조사자 능력 단추 — item 없이 누른다). */
  function itemOfSeat(seat, id, next = table()) {
    if (id === SEAT_CARD) {
      return null;
    }
    const [zone, uid] = id.split(':');
    if (zone === 'on') {
      const [, owner, host, index] = id.split(':');
      return rules().attachedOn(rules().cardHost(next, owner + ':' + host), Number(index));
    }
    return zone === 'commit' || zone === 'pile' ? { code: uid } : rules().zoneItem(seat, zone, uid);
  }

  /* 플레이 · 위협 영역의 카드 하나. id = '영역:uid' (카드 위 단추와 동작 창이 같은 꼴로 알린다). */
  function itemOf(next, id) {
    const [zone, uid] = id.split(':');
    return rules().zoneItem(shownSeat(next), zone, uid);
  }

  /* 따로 둔 카드를 판에 올린다: 장소는 빈 칸을, 적은 장소를 고른다. 그 밖의 카드는 크게 보기만. */
  /* 12-22 망령 「차례대로 전부」(이야기 카드): 따로 둔 · 더미에서 뽑은 이야기 카드는 글과 함께 띄워, 읽은 일은 단추로 처리한다. */
  function openAsideStory(index) {
    const code = table().aside[index];
    openDialog('sheet', {
      title: '이야기 — 「' + cardOf(code).name + '」',
      code,
      note: '글을 읽고 처리해 주세요. 단추는 꼴이 정해진 일만 해요.',
      secondary: storyButtons({ story: code, front: code }).concat([
        ['asideMove', '옮기기… (주요사건 옆 · 장소 · 승점 …)', { id: String(index) }],
        ['asideGiveOpen', '조사자에게 주기', { id: String(index) }],
      ]),
    });
  }

  /* 준비 줄 「세팅: 맡기기 … 손으로|덱에 섞기|칸 없이」가 정한 갈 곳(room/state 0771_prep giveAsTold). */
  const GIVE_HINTS = {
    손으로: '고른 조사자가 시작 손에 더해 가지고 시작해요.',
    '덱에 섞기': '고른 조사자의 덱에 섞어요(이번 시나리오 동안).',
    '칸 없이': '고른 조사자의 플레이 영역에 가고, 조력자 칸을 차지하지 않아요.',
  };

  function pickAside(index) {
    const code = table().aside[index];
    const type = cardOf(code).type_code;
    if (type === 'location') {
      pickSlot(MKH.text.josa('「' + cardOf(code).name + '」을(를) 놓을 칸을 골라 주세요.'), (next, row, col) =>
        rules().placeAside(next, index, row, col),
      );
    } else if (type === 'enemy') {
      pickPlace(MKH.text.josa('「' + cardOf(code).name + '」이(가) 나타날 장소를 판에서 눌러 주세요.'), (next, placeUid) =>
        rules().spawnAside(next, index, placeUid),
      );
    } else if (type === 'story' && !ui.asideGive) {
      openAsideStory(index);
    } else if (type === 'asset' && !ui.asideGive) {
      /* 12-19 22:55 시험방 제보(피터 클로버 「플레이어 카드로 인식되어 그냥 꺼내려고 하면 손에 들라고 함」): 자산은 장소에 둘지 조사자에게 줄지 고른다. */
      ui.focus = { index };
      choose('「' + cardOf(code).name + '」을(를) 어디에 둘까요?', 'asideAssetTo', [
        ['place', '판의 장소에 놓기(조종하는 사람 없이)'],
        ['seat', '조사자에게 주기(플레이 영역)'],
      ]);
    } else {
      ui.focus = { index };
      openTargets('asideGive', code, whoTargets(rules().seatList(table())), {
        title: '누구에게 줄까요?',
        hint: GIVE_HINTS[(table().giveTo || {})[code]] || '자산은 플레이 영역에, 그 밖의 카드는 손에 가요.',
      });
    }
  }

  /* 더미에서 뽑은 카드는 「따로 둔 카드」로 나오므로, 바로 이어서 놓을 자리를 고르게 한다. */
  function drawPile(name, how = 'drawPile') {
    let index = -1;
    change((next) => {
      index = rules()[how](next, ...(how === 'explorePile' ? [actor(next)] : []), name);
    });
    if (index >= 0) {
      pickAside(index);
    }
  }

  /* 따로 둔 카드를 새 더미로 보낼 때 그 더미의 이름. */
  const NEW_PILE = '새_더미';

  /* 「탐사」 동작이 붙는 더미의 이름(잊힌 시대의 탐사 덱 — tools/build_auto.py 의 PILE_NAMES 가 붙이는 이름). */
  const EXPLORE_PILE = '탐사';

  /* 더미 창의 동작: 고른 것 → 하는 일. */
  function pileLabel(name) {
    return name.replace(/_/g, ' ');
  }

  /* 12-10 08:45 망령 「이거 ui 보강 안되있고」: 시나리오 더미 창 — 글 목록 대신 카드 창 꼴(왼쪽 더미 뒷면 · 장수, 오른쪽 큰 단추 · 작은 단추). */
  /* 더미마다 뽑는 단추: 여느 더미는 맨 위, 심연(조우 덱)은 맨 밑 — 카드마다 다른 처리는 room/state 079999_abyss. */
  function pileDraws(name) {
    if (name === table().abyss) {
      return [
        ['encounterDraw', '맨 밑에서 조우 카드 뽑기', { primary: true }],
        ['pileDo', '맨 밑 한 장 뽑기 (종류대로 처리)', { id: 'bottom' }],
      ];
    }
    const draw = ['pileDo', '맨 위 카드 뽑기', { id: 'draw', primary: true }];
    return name === EXPLORE_PILE ? [draw, ['pileDo', '탐사 — 이어진 장소나 재앙이 나올 때까지 (행동 1)', { id: 'explore', primary: true }]] : [draw];
  }

  const PILE_WHOLE = [
    ['pileDo', '모두 조우 덱에 섞기', { id: 'allDeck' }],
    ['pileDo', '모두 조우 버린 더미로', { id: 'allDiscard' }],
    ['pileDo', '모두 따로 두기', { id: 'allAside' }],
  ];

  function openPileMenu(name) {
    const pile = (table().piles || []).find((item) => item.name === name);
    if (!pile) {
      return;
    }
    ui.focus = { pile: name, reopen: () => openPileMenu(name) };
    openDialog('sheet', {
      title: '더미 「' + pileLabel(name) + '」',
      code: '',
      art: view().backHtml(pileLabel(name), pile.codes.length, 'dialogClose'),
      stats: [['남은 카드', pile.codes.length + '장']],
      note:
        name === table().abyss
          ? '이 시나리오의 조우 덱이에요 — 늘 맨 밑에서 뽑고, 버린 조우 카드는 맨 위로 가요. 무엇이 있는지는 들여다보기로만 봐요.'
          : '시나리오가 따로 쌓아 둔 더미예요. 뒷면이라 무엇이 있는지는 들여다보기로만 봐요.',
      primary: pileDraws(name),
      secondary: [
        ['pileDo', '섞기', { id: 'shuffle' }],
        ['pileDo', '들여다보기 (맨 위부터)', { id: 'look' }],
      ].concat(name === table().abyss ? [] : PILE_WHOLE),
    });
  }

  const PILE_DOES = {
    draw: drawPile,
    bottom: (name) => {
      dialogs().close();
      thenDecide(() => change((next) => rules().pileCard(next, actor(next), name, true) && ''));
    },
    explore: (name) => drawPile(name, 'explorePile'),
    shuffle: (name) => change((next) => rules().shufflePile(next, name)),
    look: (name) =>
      openPile('더미 「' + pileLabel(name) + '」 (맨 위부터)', table().piles.find((pile) => pile.name === name).codes, [['pileMove', '옮기기…']]),
    /* 12-19 22:55 시험방 제보 「더미 클릭 - 확인하기 - 옮기기 - 조우 덱에 섞기 4단계를 카드 장수 만큼 개노가다」: 더미 통째로. */
    allDeck: (name) => pileAll(name, 'deck'),
    allDiscard: (name) => pileAll(name, 'discard'),
    allAside: (name) => pileAll(name, 'aside'),
  };

  function pileAll(name, dest) {
    dialogs().close();
    change((next) => rules().pileAllTo(next, name, dest));
  }

  /* 따로 둔 카드 창 머리의 일괄 단추(조우 세트 통째로 · 세트에서 무작위 적). */
  function asideHead() {
    const sets = rules().asideSets(table());
    if (!sets.length) {
      return '';
    }
    return (
      '<div class="bar wrap">' +
      '<button class="mini" data-do="asideSetDeckOpen">조우 세트 통째로 조우 덱에 섞기…</button>' +
      (sets.some((item) => item.enemies) ? '<button class="ghost mini" data-do="asideSetSpawnOpen">조우 세트에서 무작위 적 출현…</button>' : '') +
      '</div>'
    );
  }

  function asideSetItems(onlyEnemies) {
    return rules()
      .asideSets(table())
      .filter((item) => !onlyEnemies || item.enemies)
      .map((item) => [item.set, item.name + ' — ' + (onlyEnemies ? '적 ' + item.enemies : item.count) + '장']);
  }

