/* 캠페인 기록지. TTS 모드(SCED)의 기록지를 옮긴 것 — 인쇄된 기록지 그림 위에 체크 칸 · 수치 칸 · 글 칸을 자리 맞춰 얹는다.
   자료는 data/logs.json(tools/build_logs.py 가 만든다). 적은 값은 캠페인 진행 문서의 sheets[기록지 id] = { c: {칸: true}, n: {칸: 수}, t: {칸: 글} } 에 둔다.
   12-09 망령 「기록지는 tts 쪽 거 제대로 옮겨옴?」 → 「다 해」. 화면만 만든다 — 어디에 저장할지는 부르는 쪽(탁자 · 세션 노트)이 정한다. */
MKH.logsheet = (function () {
  const { escape } = MKH.text;
  let logs = null;
  /* TTS 타일 안쪽 좌표(−1 ~ 1)를 그림의 백분율 자리로: 가운데가 50%, 한쪽 끝까지가 50%. */
  const HALF = 50;
  /* 글 칸의 폭: 스크립트의 width(2000 이 조사자 한 칸)를 그림 폭의 백분율로. */
  const WIDTH_PER_UNIT = 0.0105;
  const ROW_HEIGHT = 2.6;

  async function load() {
    if (!logs) {
      const response = await fetch(MKH.config.dataUrl('logs'));
      logs = response.ok ? await response.json() : [];
    }
    return logs;
  }

  function list() {
    return logs || [];
  }

  /* 기록지의 스크립트 폴더 → 우리 자료의 캠페인 열쇠. 공식 캠페인은 한국어 이름으로 보여 주고 목록 앞에 둔다. */
  const CYCLE_OF = {
    NightOfTheZealot: 'core',
    TheDunwichLegacy: 'dwl',
    ThePathToCarcosa: 'ptc',
    TheForgottenAge: 'tfa',
    TheCircleUndone: 'tcu',
    'TheDream-Eaters': 'tde',
    TheInnsmouthConspiracy: 'tic',
    EdgeOfTheEarth: 'eoe',
    TheScarletKeys: 'tsk',
    TheFeastOfHemlockVale: 'fhv',
    TheDrownedCity: 'tdc',
  };

  function cycleOf(log) {
    return CYCLE_OF[log.id.split('/')[0]] || '';
  }

  /* 보여 줄 이름: 공식 캠페인은 「<캠페인> 기록지 <쪽>」, 그 밖은 TTS 의 이름 그대로. */
  function label(log) {
    const page = (log.id.match(/(\d+)$/) || [])[1];
    return cycleOf(log) ? MKH.data.nameOf('cycles', cycleOf(log)) + ' 기록지' + (page ? ' ' + page : '') : log.name;
  }

  /* 고르는 목록: 공식 캠페인이 먼저. */
  function choices() {
    return list()
      .slice()
      .sort((left, right) => Boolean(cycleOf(right)) - Boolean(cycleOf(left)));
  }

  function get(id) {
    return list().find((log) => log.id === id) || null;
  }

  function place(entry) {
    return `left:${(HALF + entry.x * HALF).toFixed(2)}%;top:${(HALF + entry.z * HALF).toFixed(2)}%`;
  }

  function checkboxHtml(entry, index, values) {
    const on = Boolean((values.c || {})[index]);
    return `<button class="lscheck${on ? ' on' : ''}" style="${place(entry)}" data-ls="c" data-i="${index}" title="${escape(entry.label)}">${on ? '✔' : ''}</button>`;
  }

  function counterHtml(entry, index, values) {
    const value = (values.n || {})[index] || 0;
    return (
      `<span class="lscount" style="${place(entry)}" title="${escape(entry.label)}"><button data-ls="n" data-i="${index}" data-by="-1">−</button>` +
      `<b>${value}</b><button data-ls="n" data-i="${index}" data-by="1">+</button></span>`
    );
  }

  function textboxHtml(entry, index, values) {
    const rows = entry.rows || 1;
    const size = `width:${((entry.width || 2000) * WIDTH_PER_UNIT).toFixed(1)}%;height:${(rows * ROW_HEIGHT).toFixed(1)}%`;
    const text = escape((values.t || {})[index] || '');
    return `<textarea class="lstext" style="${place(entry)};${size}" data-ls="t" data-i="${index}" title="${escape(entry.label)}" rows="${rows}">${text}</textarea>`;
  }

  /* 칸 종류 → [자료의 묶음 이름, 그리는 함수] */
  const KINDS = [
    ['checkbox', checkboxHtml],
    ['counter', counterHtml],
    ['textbox', textboxHtml],
  ];

  function html(log, values) {
    const controls = KINDS.flatMap(([name, draw]) => log.kinds[name].map((entry, index) => draw(entry, index, values || {})));
    return `<div class="logscroll"><div class="logsheet"><img src="${escape(log.image)}" alt="${escape(log.name)}">${controls.join('')}</div></div>`;
  }

  /* 눌림 · 입력을 값에 적는다. 기록지의 칸이 아니면 false. */
  function apply(values, target) {
    const data = target.dataset;
    if (!data.ls) {
      return false;
    }
    values[data.ls] = values[data.ls] || {};
    if (data.ls === 'c') {
      values.c[data.i] = !values.c[data.i];
    } else if (data.ls === 'n') {
      values.n[data.i] = Math.max(0, (values.n[data.i] || 0) + Number(data.by));
    } else {
      values.t[data.i] = target.value;
    }
    return true;
  }

  return { load, list, choices, label, get, html, apply };
})();
