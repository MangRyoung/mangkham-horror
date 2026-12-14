/* 캠페인 기록지. TTS 모드(SCED)의 기록지를 옮긴 것 — 인쇄된 기록지 그림 위에 체크 칸 · 수치 칸 · 글 칸을 자리 맞춰 얹는다.
   자료는 data/logs.json(tools/build_logs.py 가 만든다). 적은 값은 캠페인 진행 문서의 sheets[기록지 id] = { c: {칸: true}, n: {칸: 수}, t: {칸: 글} } 에 둔다.
   12-09 망령 「기록지는 tts 쪽 거 제대로 옮겨옴?」 → 「다 해」. 화면만 만든다 — 어디에 저장할지는 부르는 쪽(탁자 · 세션 노트)이 정한다. */
MKH.logsheet = (function () {
  const { escape } = MKH.text;
  let logs = null;
  /* 가운데가 50%, 한쪽 끝까지가 50%. */
  const HALF = 50;
  /* 12-14 (전부 검토 — 기록지 42장의 칸 자리를 그림에 겹쳐 대조): 칸 자리(x, z)는 TTS 오브젝트의 안쪽 좌표인데, 그림 끝까지의 거리가 오브젝트 꼴과 그림 비율마다 다르다.
     전에는 모두 1 로 보아 토큰 기록지 26장(진홍색 열쇠 · 햄록 베일 · 수몰된 도시 등)과 세로로 긴 타일(지구의 끝자락)의 칸이 밖으로 나가거나 가운데로 몰렸다.
     꼴 → 그림 비율(높이 / 폭)을 받아 [가로 끝, 세로 끝]. 타일은 긴 쪽이 1, 토큰은 넓이가 같게(정사각형이면 1.8) — 그림에 겹쳐 맞춘 값. */
  const TOKEN_HALF = 1.8;
  const SHAPES = {
    tile: (ratio) => [Math.min(1, 1 / ratio), Math.min(1, ratio)],
    token: (ratio) => [TOKEN_HALF / Math.sqrt(ratio), TOKEN_HALF * Math.sqrt(ratio)],
  };

  function halves(log) {
    const [width, height] = log.size || [1, 1];
    return SHAPES[log.shape || 'tile'](height / width);
  }
  /* 글 칸의 폭: 스크립트의 width(2000 이 조사자 한 칸)를 그림 폭의 백분율로(끝까지가 1 인 타일 기준 — 다른 꼴은 그 끝 거리로 나눈다). */
  const WIDTH_PER_UNIT = 0.0105;
  const ROW_HEIGHT = 2.6;

  async function load() {
    if (!logs) {
      logs = await MKH.data.fetchJson('logs').catch(() => []);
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

  function place(entry, [acrossHalf, downHalf]) {
    return `left:${(HALF + (entry.x / acrossHalf) * HALF).toFixed(2)}%;top:${(HALF + (entry.z / downHalf) * HALF).toFixed(2)}%`;
  }

  function checkboxHtml(entry, index, values, half) {
    const on = Boolean((values.c || {})[index]);
    return `<button class="lscheck${on ? ' on' : ''}" style="${place(entry, half)}" data-ls="c" data-i="${index}" title="${escape(entry.label)}">${on ? '✔' : ''}</button>`;
  }

  function counterHtml(entry, index, values, half) {
    const value = (values.n || {})[index] || 0;
    return (
      `<span class="lscount" style="${place(entry, half)}" title="${escape(entry.label)}"><button data-ls="n" data-i="${index}" data-by="-1">−</button>` +
      `<b>${value}</b><button data-ls="n" data-i="${index}" data-by="1">+</button></span>`
    );
  }

  function textboxHtml(entry, index, values, half) {
    const rows = entry.rows || 1;
    const size = `width:${(((entry.width || 2000) * WIDTH_PER_UNIT) / half[0]).toFixed(1)}%;height:${((rows * ROW_HEIGHT) / half[1]).toFixed(1)}%`;
    const text = escape((values.t || {})[index] || '');
    return `<textarea class="lstext" style="${place(entry, half)};${size}" data-ls="t" data-i="${index}" title="${escape(entry.label)}" rows="${rows}">${text}</textarea>`;
  }

  /* 칸 종류 → [자료의 묶음 이름, 그리는 함수] */
  const KINDS = [
    ['checkbox', checkboxHtml],
    ['counter', counterHtml],
    ['textbox', textboxHtml],
  ];

  function html(log, values) {
    const half = halves(log);
    const controls = KINDS.flatMap(([name, draw]) => log.kinds[name].map((entry, index) => draw(entry, index, values || {}, half)));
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
