/* 세션 노트(mangketmon-notes)가 부르는 들머리. 룰 시스템이 「아컴호러」인 방의 시트 · 시나리오 탭에 망캄호러 화면을 붙인다.
   12-09 망령 「DB 는 거기 두되, 세션 노트 가서 방별로 편하게 제작」 · 「저장소는 분리」: 세션 노트 저장소에는 이 파일을 부르는 연결 줄만 있고,
   화면 조각(js/) · 자료(data/) · 스타일(css/)은 전부 이 저장소에서 받는다. 붙는 자리는 shadow root 라 그쪽 스타일 · id 와 섞이지 않는다. */
window.MKH = window.MKH || {};
MKH.notes = (function () {
  const source = new URL(document.currentScript.src);
  const BASE = new URL('..', source).href;
  const VERSION = source.searchParams.get('v') || '';
  /* 부르는 차례. js/store.js · sign.js · sync.js · app.js 자리에 notes/store.js · notes/host.js 가 들어간다. */
  const SCRIPTS = [
    'js/config.js',
    'js/dom.js',
    'js/data.js',
    'js/auto.js',
    'notes/store.js',
    'js/text.js',
    'js/ui.js',
    'js/autoblocks.js',
    'js/autobuild.js',
    'js/share.js',
    'js/teamtr.js',
    'notes/host.js',
    'js/cardview.js',
    'js/deckrules.js',
    'js/taboo.js',
    'js/richtext.js',
    'js/cardart.js',
    'js/cardedit.js',
    'js/atlas.js',
    'js/vale.js',
    'js/twoways.js',
    'js/supplies.js',
    'js/logbook.js',
    'js/campaign.js',
    'js/results.js',
    'js/deckimport.js',
    'js/cardimg.js',
    'js/locmap.js',
    'js/scenmake.js',
    'js/scenario.js',
    'js/custom.js',
    'js/deckstats.js',
    'js/sheetver.js',
    'js/peeksheet.js',
    'js/sheetview.js',
    'js/sheet.js',
    'js/team.js',
  ];
  /* 세션 노트 화면 이름 → [붙는 칸 id, 그 칸을 그리는 조각 이름] */
  const VIEWS = {
    mkpc: ['tab-sheet', 'sheet'],
    mkteam: ['tab-team', 'team'],
    mkcustom: ['tab-custom', 'custom'],
    mkscen: ['tab-scen', 'scenario'],
    mkrec: ['tab-results', 'results'],
  };
  const host = document.createElement('div');
  const shadow = host.attachShadow({ mode: 'open' });
  let booting = null;
  let wanted = '';
  let shown = '';
  let typingIn = null;
  let seenAs = '';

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
    const tabs = Object.values(VIEWS).map(([id]) => '<main id="' + id + '" class="tab" hidden></main>');
    return (
      '<link rel="stylesheet" href="' +
      versioned('css/app.css') +
      '"><div class="mkh-app"><p id="mkhLoading" class="hint empty">아컴호러 자료를 불러오는 중이에요.</p>' +
      tabs.join('') +
      '</div>'
    );
  }

  /* 세션 노트의 밝은 테마는 화면 전체를 뒤집어(filter) 만든다. 붙은 묶음은 한 번 더 뒤집어 제 색으로 돌리고 밝은 색 묶음을 쓴다.
     12-22: 묶음을 통째로 뒤집으면 그 안의 고정 창(카드 넣기 · 한 장 보기)이 화면이 아니라 긴 본문에 붙어 안 보였다 — 표시(data-flip)만 달고
     뒤집기는 조각마다 한다(css/app.css 의 :host([data-flip]) · 웹툴 방의 room/embed.js 와 같은 방식). */
  function followTheme() {
    const light = document.documentElement.hasAttribute('data-lt');
    host.style.colorScheme = light ? 'light' : 'dark';
    host.toggleAttribute('data-flip', light);
  }

  /* 세션 노트는 문서가 바뀔 때마다 본문 칸을 새로 갈아 끼운다. 묶음을 옮겨 붙이면 글 칸의 커서가 빠지므로 적던 칸을 기억해 두었다가 되돌린다. */
  function rememberTyping() {
    shadow.addEventListener('focusin', (event) => {
      typingIn = event.target.matches('input, textarea') ? event.target : null;
    });
    shadow.addEventListener('focusout', () => {
      if (host.isConnected) {
        typingIn = null;
      }
    });
  }

  function resumeTyping() {
    if (typingIn && shadow.contains(typingIn) && shadow.activeElement !== typingIn) {
      typingIn.focus({ preventScroll: true });
    }
  }

  async function boot() {
    await Promise.all(SCRIPTS.map(loadScript));
    MKH.dom.mount(shadow);
    await Promise.all([MKH.data.loadBase(), MKH.store.load(), MKH.auto.load(), MKH.logbook.load()]);
    Object.values(VIEWS).forEach(([, moduleName]) => MKH[moduleName].init());
    document.addEventListener('visibilitychange', () => document.hidden && MKH.store.flush());
    shadow.getElementById('mkhLoading').remove();
  }

  /* 보는 사람(GM · 앉은 자리 · 「PL 눈으로 보기」)이 바뀌면 보이는 시트와 단추가 달라진다. */
  function viewer() {
    return window.NT.gm() + '|' + window.NT.me();
  }

  function open(view) {
    shown = view;
    seenAs = viewer();
    Object.entries(VIEWS).forEach(([name, [id]]) => {
      shadow.getElementById(id).hidden = name !== view;
    });
    MKH[VIEWS[view][1]].show();
  }

  function redraw() {
    if (shown) {
      MKH[VIEWS[shown][1]].show();
    }
  }

  function fail(error) {
    booting = null;
    shadow.getElementById('mkhLoading').textContent = error.message;
  }

  /* 세션 노트가 본문 칸(el)을 그릴 때마다 부른다. 처음에만 조각을 받고, 그 뒤로는 같은 묶음을 옮겨 붙인다(적던 것 · 펼친 것이 그대로 남는다). */
  function mount(el, view) {
    wanted = view;
    el.appendChild(host);
    followTheme();
    if (!booting) {
      shadow.innerHTML = frameHtml();
      rememberTyping();
      booting = boot().then(() => open(wanted), fail);
    } else if (shown && (shown !== view || seenAs !== viewer())) {
      open(view);
    } else {
      resumeTyping();
    }
  }

  return { mount, redraw };
})();
