/* 웹툴(oremas)이 부르는 들머리. 방 설정이 「아컴호러 방」(rp.sys = 'mkh')이면 배틀 탭 자리에 탁자를 붙인다.
   12-09 망령 「시노비가미처럼 웹툴에 아캄호러 방 설정」 · 「저장소는 분리」: 웹툴 저장소에는 이 파일을 부르는 연결 줄(js/mkh_link.js)만 있고,
   화면 · 규칙(room/) · 카드 조각(js/) · 자료(data/) · 스타일(css/)은 전부 이 저장소에서 받는다. 붙는 자리는 shadow root 라 웹툴 스타일 · id 와 섞이지 않는다. */
window.MKH = window.MKH || {};
MKH.room = (function () {
  const source = new URL(document.currentScript.src);
  const BASE = new URL('..', source).href;
  const VERSION = source.searchParams.get('v') || '';
  /* 부르는 차례. js/store.js · sign.js · app.js 자리에 room/store.js · room/host.js 가 들어간다. */
  const SCRIPTS = [
    'js/config.js',
    'js/dom.js',
    'js/data.js',
    'js/auto.js',
    'room/store.js',
    'js/text.js',
    'js/ui.js',
    'js/share.js',
    'js/teamtr.js',
    'room/host.js',
    'js/cardview.js',
    'js/cardart.js',
    'js/cardimg.js',
    'js/locmap.js',
    'js/deckrules.js',
    'js/taboo.js',
    'js/deckstats.js',
    'js/sheetver.js',
    'js/sheetview.js',
    'js/atlas.js',
    'js/vale.js',
    'js/twoways.js',
    'js/supplies.js',
    'js/campaign.js',
    'js/logbook.js',
    'js/guidestate.js',
    'js/guidecond.js',
    'js/guideeffects.js',
    'js/guidecarry.js',
    'js/guidelink.js',
    'js/guidepacks.js',
    'js/guiderun.js',
    'room/state.js',
    'room/scene.js',
    'room/foeart.js',
    'room/says.js',
    'room/log.js',
    'room/view.js',
    'room/testview.js',
    'room/deckview.js',
    'room/story.js',
    'room/storypair.js',
    'room/pairview.js',
    'room/packview.js',
    'room/judged.js',
    'room/sound.js',
    'room/fx.js',
    'room/peek.js',
    'room/drag.js',
    'room/dialogs.js',
    'room/table.js',
    'room/web.js',
  ];
  const STYLES = ['css/app.css', 'css/room.css', 'css/roomtest.css', 'css/roomdeck.css'];
  const host = document.createElement('div');
  const shadow = host.attachShadow({ mode: 'open' });
  let booting = null;
  let ready = false;

  function versioned(path) {
    return BASE + path + (VERSION ? '?v=' + VERSION : '');
  }

  /* 스크립트는 한꺼번에 받고(async = false — 적힌 차례대로 실행된다) 다 될 때까지 기다린다. 하나씩 차례로 받으면 파일 수만큼 왕복이 쌓여 열 때마다 오래 걸렸다(12-09). */
  function loadScript(path) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = versioned(path);
      script.async = false;
      script.onload = resolve;
      script.onerror = () => reject(new Error(path + ' 을(를) 불러오지 못했어요.'));
      document.head.appendChild(script);
    });
  }

  function frameHtml() {
    const links = STYLES.map((path) => '<link rel="stylesheet" href="' + versioned(path) + '">');
    return (
      links.join('') +
      '<div class="mkh-app mkh-room"><p id="mkhLoading" class="hint empty">아컴호러 자료를 불러오는 중이에요.</p>' +
      '<main id="roomTable"></main><dialog id="roomDialog" class="roomdialog"></dialog></div>'
    );
  }

  /* 웹툴의 밝은 테마(화이트 · 시노비)는 화면 전체를 뒤집어(filter) 만든다. 탁자는 제 색으로 돌려야 하는데,
     12-15 망령 「화면을 뒤집지 마」: 묶음(host)을 통째로 다시 뒤집으면 그 안의 고정 자리(채팅 칸으로 옮긴 손 줄)가 묶음에 갇힌다 —
     묶음에는 표시(data-flip)만 달고, 다시 뒤집기는 탁자의 조각마다 한다(css/room.css 의 :host([data-flip])). */
  function followTheme() {
    const light = document.documentElement.hasAttribute('data-lt');
    host.style.colorScheme = light ? 'light' : 'dark';
    host.toggleAttribute('data-flip', light);
  }

  /* 12-10 08:51 망령 「망각 테마로 오니까 색반전 되버림」: 화이트 → 망각처럼 테마만 바꾸면 탁자를 다시 그리지 않아 뒤집기가 남았다 — 테마 표시(data-lt)가 바뀌면 바로 따른다. */
  new MutationObserver(followTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-lt'] });

  async function boot() {
    await Promise.all(SCRIPTS.map(loadScript));
    MKH.dom.mount(shadow);
    await Promise.all([MKH.data.loadBase(), MKH.data.loadEncounter(), MKH.store.load(), MKH.teamtr.load(), MKH.auto.load()]);
    MKH.table.init();
    MKH.roomlog.init(versioned('css/roomlog.css'), versioned('fonts/arkham-icons.woff'));
    (window.OM_APP.relog || window.OM_APP.renderLog)();
    shadow.getElementById('mkhLoading').remove();
    ready = true;
    /* 12-13: 탁자 위 화자 줄(웹툴 mkh_link speakerBar)이 판 위의 적을 알게 웹툴 화면을 한 번 더 그린다. */
    window.OM_APP.renderScene();
  }

  function fail(error) {
    booting = null;
    shadow.getElementById('mkhLoading').textContent = error.message;
  }

  /* 12-09 망령 「채팅창을 좀 위로 올리고 보드를 좌우 넓게 쓰는 게 나을 수도」: 넓은 화면에서 웹툴은 탁자일 때 채팅 창을 오른쪽 위에 짧게 띄운다(body.v-wide).
     그 자리를 비워 두려고 채팅 창의 크기를 재서 묶음에 알려 준다(css/room.css 의 .rtop 이 그만큼 물러난다). 옆에 길게 두는 쪽(body.mkh-side)은 이 브라우저에 기억한다. */
  const DOCK_KEY = 'mkh.room.chatside';
  /* 채팅 창 자리 표(12-09 망령 채팅 자리 예시샷 2 「2느낌은 좋은데 …」): [기억하는 값, 이름, body 에 다는 class]. 탁자 메뉴에서 차례로 바꾼다.
     기본 = 오른쪽 아래에 작게(웹툴 css/app.css 의 body.v-wide 묶음이 그린다). */
  /* 12-09 08:30 망령 「채팅은 그냥 기존처럼 오른쪽에 따로 고정 칸 너비를 만들어서 분리하는 게 맞겠다」: 기본 = 옆에 길게(판 · 스탠딩과 안 겹친다).
     기억해 둔 값이 없거나 옛 값('1')이면 기본으로 간다. 작게 · 위쪽은 탁자 메뉴에서 고르면 그대로 쓸 수 있다. */
  const DOCKS = [
    ['', '오른쪽에 따로(고정 칸)', 'mkh-side'],
    ['small', '오른쪽 아래에 작게', ''],
    ['top', '위쪽에 짧게', 'mkh-top'],
  ];

  function dock() {
    return DOCKS.find(([value]) => value === localStorage.getItem(DOCK_KEY)) || DOCKS[0];
  }

  function applyChatDock() {
    DOCKS.filter(([, , className]) => className).forEach(([value, , className]) => document.body.classList.toggle(className, dock()[0] === value));
  }

  function toggleChatDock() {
    localStorage.setItem(DOCK_KEY, DOCKS[(DOCKS.indexOf(dock()) + 1) % DOCKS.length][0]);
    applyChatDock();
    window.OM_APP.renderScene();
  }

  function reserveChat() {
    const side = document.getElementById('side');
    const floating = side && getComputedStyle(side).position === 'absolute';
    host.style.setProperty('--chat-w', floating ? side.offsetWidth + 'px' : '0px');
    host.style.setProperty('--chat-h', floating ? side.offsetHeight + 'px' : '0px');
  }

  /* 12-15 망령 「핸드를 채팅 입력칸 위쪽에 배치하는건?」(예시 그림에 손 줄을 채팅 칸 아래로 옮겨 그림): 채팅을 오른쪽에 따로 둔 넓은 화면에서는
     손 줄을 채팅 기록(#log)과 입력칸(.inbox) 사이에 띄운다 — 가운데는 판과 플레이 영역만 남는다. 손 줄은 묶음 안에 그대로 두고(눌림 · 끌기가 한 벌) 자리만
     화면에 고정해(css .hand-side) 채팅 기록을 손 줄 높이만큼 줄인다(log 의 margin-bottom). 탁자를 떠나면 되돌린다. */
  const HAND_SIDE_MIN = 1200;
  const HAND_GAP = 6;

  function handSlot() {
    const side = document.getElementById('side');
    const log = document.getElementById('log');
    const inbox = side && side.querySelector('.inbox');
    const docked = document.body.classList.contains('mkh-side') && window.innerWidth >= HAND_SIDE_MIN;
    return docked && log && inbox && host.isConnected && log.offsetWidth > 260 ? { log, inbox } : null;
  }

  function placeHand() {
    const frame = shadow.querySelector('.mkh-room');
    const hand = shadow.querySelector('.rhand');
    const slot = hand && hand.getClientRects().length ? handSlot() : null;
    const log = document.getElementById('log');
    if (frame) {
      frame.classList.toggle('hand-side', Boolean(slot));
    }
    if (!slot) {
      if (log) {
        log.style.marginBottom = '';
      }
      placeMat();
      return;
    }
    const column = slot.log.getBoundingClientRect();
    host.style.setProperty('--hand-left', column.left + 'px');
    host.style.setProperty('--hand-width', column.width + 'px');
    host.style.setProperty('--hand-bottom', window.innerHeight - slot.inbox.getBoundingClientRect().top + 'px');
    const atBottom = nearBottom(slot.log);
    slot.log.style.marginBottom = hand.offsetHeight + HAND_GAP + 'px';
    followLog(slot.log, atBottom);
    placeMat();
  }

  /* 12-21 15:43 망령 「보드를 본인이 원하면 저기 세션/잡담 쪽에 보드 탭으로 넘겨서 화면을 더 넓게 쓸 수도 있으면」 ·
     16:35 「세션/잡담 가면 보드가 아래 막 생기는거 좀 불편함. 그냥 체크로 보드판 고정을 시킬지 말지 고를 수 있게 해」:
     판 왼쪽 아래의 체크 「보드 고정」(기본 켜짐 = 보드 칸이 맵 아래)을 끄면 보드 칸(내 조사자의 매트 · 플레이 영역 .rmat)은 맵 아래에서 빠지고
     채팅 탭 줄(#ctabs — 세션 · 잡담 옆)의 「보드」 탭에서만 보인다(css .mat-side — 손 줄처럼 묶음 안에 둔 채 자리만 화면에 고정, 채팅 기록 자리).
     세션 · 잡담 탭을 보는 동안은 보드 칸을 숨기고(.mat-off) 맵은 그대로 넓게 둔다. 체크는 이 브라우저에 기억, 어느 탭을 보고 있었는지는 이 화면에서만.
     채팅을 오른쪽에 따로 둔 넓은 화면에서만 — 아니면 체크도 탭도 없고 보드 칸은 늘 맵 아래. */
  const MAT_KEY = 'mkh.room.matside';
  const watchedTabs = new WeakSet();
  let matTabOn = true;

  function matFloating() {
    return localStorage.getItem(MAT_KEY) === '1';
  }

  function matPin() {
    return { can: Boolean(handSlot()), pinned: !matFloating() };
  }

  function toggleMatPin() {
    localStorage.setItem(MAT_KEY, matFloating() ? '0' : '1');
    matTabOn = true;
    redraw();
  }

  function showMatTab(on) {
    matTabOn = on;
    redraw();
  }

  /* 탭 줄에 「보드」 단추를 세우거나 거둔다. 웹툴이 탭 줄을 다시 그리면 단추가 사라지므로 지켜보다 다시 세운다. */
  function syncMatTab(tabs, can, on) {
    if (!tabs) {
      return;
    }
    let button = tabs.querySelector('.mkh-mattab');
    if (!can) {
      if (button) {
        button.remove();
      }
      return;
    }
    if (!button) {
      button = document.createElement('button');
      button.type = 'button';
      button.className = 'mkh-mattab';
      button.textContent = '보드';
      button.title = '내 조사자 보드(매트 · 플레이 영역). 맵 아래에 두려면 판 왼쪽 아래의 「보드 고정」을 켜요.';
      tabs.insertBefore(button, tabs.querySelector('.tkadd'));
    }
    button.classList.toggle('on', on);
    if (!watchedTabs.has(tabs)) {
      watchedTabs.add(tabs);
      tabs.addEventListener(
        'click',
        (event) => {
          const mine = event.target.closest('.mkh-mattab');
          if (mine) {
            event.stopPropagation();
            showMatTab(true);
          } else if (matFloating() && matTabOn && event.target.closest('button')) {
            showMatTab(false);
          }
        },
        true,
      );
      new MutationObserver(() => {
        if (!tabs.querySelector('.mkh-mattab')) {
          placeMat();
        }
      }).observe(tabs, { childList: true });
    }
  }

  function placeMat() {
    const frame = shadow.querySelector('.mkh-room');
    const tabs = document.getElementById('ctabs');
    const log = document.getElementById('log');
    const slot = shadow.querySelector('.rmat') ? handSlot() : null;
    const floating = Boolean(slot && tabs && matFloating());
    const shown = floating && matTabOn;
    syncMatTab(tabs, floating, shown);
    if (frame) {
      frame.classList.toggle('mat-side', floating);
      frame.classList.toggle('mat-off', floating && !shown);
    }
    if (tabs) {
      tabs.classList.toggle('mkh-maton', shown);
    }
    if (log) {
      log.style.visibility = shown ? 'hidden' : '';
    }
    if (shown) {
      const box = slot.log.getBoundingClientRect();
      host.style.setProperty('--mat-left', box.left + 'px');
      host.style.setProperty('--mat-top', box.top + 'px');
      host.style.setProperty('--mat-width', box.width + 'px');
      host.style.setProperty('--mat-height', box.height + 'px');
    }
  }

  /* 12-15 망령 「카드 보고 있을 땐 채팅이 자동으로 안 내려가서 매번 스크롤 해야되는거 불편함」: 손 칸 높이만큼 채팅 기록이 줄었다 늘었다 하면서 맨 아래에서 밀려나,
     웹툴의 「맨 아래 근처면 따라 내려가기」(48px)가 풀렸다. 손 칸이 채팅 칸에 있는 동안은 맨 아래에 있던 채팅 기록을 맨 아래에 붙여 둔다
     — 자리를 다시 잴 때와 새 줄이 붙을 때(MutationObserver). 위로 올려 읽는 중이면 그대로 둔다. */
  const LOG_FOLLOW = 80;
  let logAtBottom = true;
  let watchedLog = null;

  function nearBottom(log) {
    return log.scrollHeight - log.scrollTop - log.clientHeight < LOG_FOLLOW;
  }

  function followLog(log, atBottom) {
    if (atBottom) {
      log.scrollTop = log.scrollHeight;
    }
    if (watchedLog !== log) {
      watchedLog = log;
      log.addEventListener('scroll', () => (logAtBottom = nearBottom(log)), { passive: true });
      new MutationObserver(() => {
        if (logAtBottom && shadow.querySelector('.hand-side')) {
          log.scrollTop = log.scrollHeight;
        }
      }).observe(log, { childList: true, subtree: true });
    }
    logAtBottom = nearBottom(log);
  }

  /* 탁자 탭을 떠나면(묶음이 문서에서 떨어지면) 채팅 기록의 줄인 자리를 되돌린다. */
  new MutationObserver(() => {
    if (!host.isConnected) {
      placeHand();
    }
  }).observe(document.body, { childList: true, subtree: true });

  /* 창 크기가 바뀌면 채팅 창이 뜨거나 내려앉으므로 비울 자리를 다시 잰다. */
  window.addEventListener('resize', reserveChat);
  window.addEventListener('resize', placeHand);

  function redraw() {
    reserveChat();
    if (ready) {
      MKH.table.show();
    }
  }

  /* 12-10 08:51 망령 「이런거 ui도 좀 꾸며봐」: 탁자 탭을 열지 않은 채팅에서도 채팅 카드(room/log.js)를 쓰게 조각만 먼저 받아 둔다(붙이는 것은 mount 때). */
  function warm() {
    if (!booting) {
      shadow.innerHTML = frameHtml();
      booting = boot().then(redraw, fail);
    }
  }

  /* 웹툴이 배틀 탭 칸(el)을 그릴 때마다 부른다(방 상태가 바뀔 때마다). 처음에만 조각을 받고, 그 뒤로는 같은 묶음을 옮겨 붙여 다시 그린다. */
  function mount(el) {
    if (host.parentNode !== el) {
      el.textContent = '';
      el.appendChild(host);
    }
    followTheme();
    applyChatDock();
    if (!booting) {
      shadow.innerHTML = frameHtml();
      booting = boot().then(redraw, fail);
    } else {
      redraw();
    }
  }

  /* 웹툴의 배틀 대사창(rp_ui battleSay)이 스탠딩 · 대사를 띄울 자리 = 지도 판. 12-09 망령 「맵 보드 좌우가 좀 비는데 … 대사칸 · 스탠딩 … 양쪽에서 나오게」.
     판이 shadow root 안이라 웹툴이 직접 못 찾으므로 연결 줄(js/mkh_link.js sayBox)이 여기서 받아 간다. 그리는 것은 웹툴 쪽 한 벌 그대로. */
  function sayBox() {
    const board = shadow.querySelector('.rboard');
    return board ? sayArea(board) : null;
  }

  /* 12-09 망령 「오른쪽 아래 채팅 창이 오른쪽 대사창 스탠딩 자리를 덮는 건 문제」: 웹툴은 여기서 준 칸의 자리(크기)에 맞춰 대사창을 띄운다.
     채팅 창이 떠서 판의 오른쪽을 덮고 있으면 그만큼 오른쪽을 뺀 칸(.sayarea)을 내준다 — 오른쪽 스탠딩이 채팅 창 바로 왼쪽에 선다.
     판은 방 상태가 바뀔 때마다 다시 그려지므로 칸은 부를 때마다 있는지 보고 만든다. */
  function sayArea(board) {
    let area = board.querySelector('.sayarea');
    if (!area) {
      area = document.createElement('div');
      area.className = 'sayarea';
      board.appendChild(area);
    }
    area.style.right = chatOverlap(board) + 'px';
    return area;
  }

  /* 떠 있는 채팅 창이 판의 오른쪽을 덮은 폭(덮지 않으면 0). */
  function chatOverlap(board) {
    const side = document.getElementById('side');
    if (!side || !['absolute', 'fixed'].includes(getComputedStyle(side).position)) {
      return 0;
    }
    const chat = side.getBoundingClientRect();
    const box = board.getBoundingClientRect();
    const covers = chat.width > 0 && chat.top < box.bottom && chat.bottom > box.top && chat.left > box.left + box.width / 2;
    return covers ? Math.max(0, Math.round(box.right - chat.left)) : 0;
  }

  /* 대사창이 내려올 수 있는 아래 끝(화면 좌표): 화면 아래에 붙여 둔 손 줄의 위쪽. 손 줄이 붙어 있지 않으면(휴대폰) 한계 없음 — 12-15 다시 붙임. 12-14 에는 손 줄이 늘 제자리(sticky 를 걷음). */
  function sayFloor() {
    const hand = shadow.querySelector('.rhand');
    return hand && getComputedStyle(hand).position === 'sticky' ? hand.getBoundingClientRect().top : Infinity;
  }

  /* 12-13 망령 「GM 으로 진행할 때 화자 변경 좀 편했으면」 · 「몬스터들도 스탠딩 느낌」: 웹툴 화자 줄(rp_ui bspkHtml)에 판 위의 적을 세우고,
     그 적으로 말하면 적 카드 그림으로 만든 스탠딩(room/foeart.js)이 대사창에 선다. 연결 줄(js/mkh_link.js)이 받아 간다. 조각이 아직 없으면 빈 것. */
  function foes() {
    return ready ? MKH.foeart.onBoard(MKH.host.table()) : [];
  }

  function foeChar(name) {
    return ready ? MKH.foeart.speakerOf(MKH.host.table(), name) : null;
  }

  /* 12-14 망령 「아컴호러는 (포켓몬 기능 호환) 괜찮은지 살펴봐」: 웹툴 시트 탭(→ 조사자) · RP 아래 띠(내 캐릭터 · 굴림 · 대화)가 조사자를 쓰게(room/web.js).
     조각이 아직 없으면 받아 두고(warm) 다 되면 웹툴 화면을 다시 그린다. */
  function renderSheets(el) {
    if (ready) {
      MKH.roomweb.renderSheets(el);
      return;
    }
    el.innerHTML = '<div class="lobby muted">아컴호러 조사자를 불러오는 중…</div>';
    warm();
  }

  function meInfo(key) {
    if (!ready) {
      warm();
      return null;
    }
    return MKH.roomweb.meInfo(key);
  }

  function rpAct(kind) {
    if (!ready) {
      warm();
      booting.then(() => ready && MKH.roomweb.rpAct(kind));
      return;
    }
    MKH.roomweb.rpAct(kind);
  }

  return {
    placeHand,
    matPin,
    toggleMatPin,
    mount,
    warm,
    redraw,
    toggleChatDock,
    chatDockLabel: () => dock()[1],
    sayBox,
    sayFloor,
    foes,
    foeChar,
    renderSheets,
    meInfo,
    rpAct,
  };
})();
