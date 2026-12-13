/* 판 위 적의 스탠딩 그림. 12-13 망령 「GM 으로 진행할 때 화자 변경 좀 편했으면 좋겠고 몬스터들도 스탠딩 느낌이 좀 있음 좋겠는데」:
   적 카드의 그림 칸(아컴호러 적 카드는 그림이 카드 아래쪽에 있다)을 잘라, 웹툴 대사창(rp_ui battleSay)에 세울 그림을 이 브라우저에서 만든다.
   판 위의 적은 카드 그대로 둔다(12-13 18:44 망령 「몬스터 보드 위에 올리는건 카드가 나을 것 같고」 — 잠깐 스탠디로 바꿨다가 되돌림).
   저장 · 업로드하지 않는다 — blob 주소라 그 화면의 기억에만 있고, 화면마다 같은 카드 그림에서 같은 그림을 만든다.
   웹툴에서 그 이름의 엑스트라 · 관계도 인물에 스탠딩을 올려 두면 대사창에는 그것이 먼저다(rp_ui charOf) — 이것은 올린 그림이 없을 때의 기본. */
MKH.foeart = (function () {
  /* 적 카드 한 칸 안의 그림 자리(카드 폭 · 높이에 대한 비율). 코어 식인귀 · 던위치 잡아채는 공포의 존재 · 카르코사 왕실의 특사로 맞춤(12-13) —
     묶음마다 하나씩 79묶음을 그려 보니 공식 · 돌아온 판 · 단독 시나리오가 모두 이 자리였다.
     몇몇 팬 묶음(82 등)은 그림이 위에 있고 아래가 글 상자다 — 아래 자리가 양피지 색(밝고 채도 낮음)으로 PARCHMENT_LIMIT 넘게 차 있으면 위 자리를 쓴다. */
  const ART_BOXES = {
    bottom: { left: 0.03, top: 0.6, right: 0.97, bottom: 0.945 },
    top: { left: 0.05, top: 0.07, right: 0.95, bottom: 0.47 },
  };
  const PARCHMENT_LIMIT = 0.45;
  /* 12-13 망령 「구울은 좌우가 짤려서 얼굴이 안나오게 됐는데?」: 그림 칸(가로 1.9 : 세로 1)에서 가운데를 잘라 내면 옆에 있는 얼굴이 잘렸다 —
     자를 창을 가로 1.15 : 세로 1 로 넓히고, 창 자리는 그림이 가장 복잡한 곳(윤곽 · 채도가 몰린 곳, 위쪽에 조금 더 무게 — 머리가 위에 있으니)으로 옮긴다. */
  const WINDOW_RATIO = 1.15;
  const FOCUS_WIDTH = 120;
  const FOCUS_CENTER_PULL = 0.25;
  /* 만드는 그림의 크기(큰 카드 그림에서) — 창 비율(1.15)과 같다. */
  const STAND_SIZE = { width: 552, height: 480 };
  /* 그림이 다 만들어지면 화면(화자 줄 · 대사창 · 채팅 초상)을 한 번 다시 그린다 — 여러 장이 한꺼번에 되면 한 번만. */
  const REDRAW_DELAY = 300;
  const made = new Map();
  const jobs = new Map();
  const focuses = new Map();
  let byName = null;
  let redrawTimer = 0;

  /* 적 카드 이름 → 번호(그림이 있는 첫 카드). 판에 없는 적(쓰러뜨린 적의 지난 대사)도 찾으려고 자료 전체에서 한 번 만든다. */
  function nameIndex() {
    if (!byName && MKH.data.state.byCode.size) {
      byName = new Map();
      MKH.data.state.byCode.forEach((card) => {
        if (card.type_code === 'enemy' && card.name && !byName.has(card.name) && MKH.data.imageOf(card.code)) {
          byName.set(card.name, card.code);
        }
      });
    }
    return byName || new Map();
  }

  /* 판 위(장소 · 판 밖)에 있는 적들 — 같은 이름은 하나만, 판에 놓인 차례대로. [{ name, code }] */
  function onBoard(table) {
    const seen = new Map();
    ((table && table.enemies) || []).forEach((enemy) => {
      const card = MKH.data.card(enemy.code);
      if (card && card.name && !seen.has(card.name)) {
        seen.set(card.name, { name: card.name, code: enemy.code });
      }
    });
    return [...seen.values()];
  }

  /* 이름으로 그 적의 카드 번호: 판 위의 것이 먼저, 없으면 자료 전체에서. */
  function codeOf(table, name) {
    const here = onBoard(table).find((foe) => foe.name === name);
    return here ? here.code : nameIndex().get(name) || '';
  }

  /* 스탠딩 그림 주소. 아직 없으면 만들기를 맡기고 '' — 다 되면 화면을 다시 그린다. */
  function standOf(code) {
    if (made.has(code)) {
      return made.get(code);
    }
    if (!jobs.has(code)) {
      jobs.set(
        code,
        make(code)
          .catch(() => '')
          .then((url) => made.set(code, url))
          .then(redrawSoon),
      );
    }
    return '';
  }

  function redrawSoon() {
    clearTimeout(redrawTimer);
    redrawTimer = setTimeout(() => {
      window.OM_APP.renderScene();
      /* 채팅의 지난 줄 초상도 새 그림으로(그림이 되기 전에 그린 줄은 빈 초상이었다) */
      (window.OM_APP.relog || window.OM_APP.renderLog)();
      const speakerButton = document.getElementById('chatAs');
      if (speakerButton && speakerButton._fill) {
        speakerButton._fill();
      }
    }, REDRAW_DELAY);
  }

  async function bitmapOf(code, big) {
    const image = MKH.data.imageOf(code);
    const blob = image ? await MKH.cardimg.blob(image, big) : null;
    return blob ? createImageBitmap(blob) : null;
  }

  async function make(code) {
    const { box, center } = await focusOf(code);
    const bitmap = await bitmapOf(code, true);
    if (!bitmap) {
      return '';
    }
    try {
      const canvas = new OffscreenCanvas(STAND_SIZE.width, STAND_SIZE.height);
      const context = canvas.getContext('2d');
      drawArt(context, bitmap, box, center, STAND_SIZE);
      fadeEdges(context, STAND_SIZE);
      addAura(context, STAND_SIZE);
      return URL.createObjectURL(await canvas.convertToBlob({ type: 'image/webp', quality: 0.9 }));
    } finally {
      bitmap.close();
    }
  }

  /* 그 카드의 그림 자리와 창 가운데(그림 칸 폭에 대한 비율, 0 ~ 1): { box, center }. 작은 카드 그림으로 한 번만 잰다. */
  const PLAIN_FOCUS = { box: ART_BOXES.bottom, center: 0.5 };

  function focusOf(code) {
    if (!focuses.has(code)) {
      focuses.set(
        code,
        bitmapOf(code, false)
          .then((bitmap) => (bitmap ? measureFocus(bitmap) : PLAIN_FOCUS))
          .catch(() => PLAIN_FOCUS),
      );
    }
    return focuses.get(code);
  }

  /* 그림 칸을 작게 줄여 그린 캔버스(픽셀을 읽으려고). */
  function shrink(bitmap, box, width) {
    const sourceWidth = bitmap.width * (box.right - box.left);
    const sourceHeight = bitmap.height * (box.bottom - box.top);
    const height = Math.round((width * sourceHeight) / sourceWidth);
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.drawImage(bitmap, bitmap.width * box.left, bitmap.height * box.top, sourceWidth, sourceHeight, 0, 0, width, height);
    return { pixels: context.getImageData(0, 0, width, height).data, width, height };
  }

  /* 아래 자리가 글 상자(양피지)면 위 자리. */
  function artBoxOf(bitmap) {
    const { pixels, width, height } = shrink(bitmap, ART_BOXES.bottom, 60);
    let parchment = 0;
    for (let index = 0; index < width * height; index += 1) {
      const red = pixels[index * 4];
      const green = pixels[index * 4 + 1];
      const blue = pixels[index * 4 + 2];
      const light = 0.3 * red + 0.59 * green + 0.11 * blue;
      parchment += light > 165 && Math.max(red, green, blue) - Math.min(red, green, blue) < 60 ? 1 : 0;
    }
    return parchment / (width * height) > PARCHMENT_LIMIT ? ART_BOXES.top : ART_BOXES.bottom;
  }

  /* 그림 칸을 작게 줄여 세로줄마다 무게를 모으고, 창 폭으로 훑어 가장 많이 모인 자리. */
  function measureFocus(bitmap) {
    try {
      const box = artBoxOf(bitmap);
      const { pixels, width, height } = shrink(bitmap, box, FOCUS_WIDTH);
      const columns = columnWeights(pixels, width, height);
      return { box, center: bestWindow(columns, Math.min(width, Math.round(height * WINDOW_RATIO))) };
    } finally {
      bitmap.close();
    }
  }

  /* 세로줄 무게 = 윤곽(밝기 차) + 채도의 합, 위쪽 줄일수록 무겁게. */
  function columnWeights(pixels, width, height) {
    const light = new Float32Array(width * height);
    const color = new Float32Array(width * height);
    for (let index = 0; index < width * height; index += 1) {
      const red = pixels[index * 4];
      const green = pixels[index * 4 + 1];
      const blue = pixels[index * 4 + 2];
      light[index] = 0.3 * red + 0.59 * green + 0.11 * blue;
      color[index] = Math.max(red, green, blue) - Math.min(red, green, blue);
    }
    const columns = new Float32Array(width);
    for (let y = 1; y < height - 1; y += 1) {
      const rowWeight = 1.4 - (0.8 * y) / height;
      for (let x = 1; x < width - 1; x += 1) {
        const index = y * width + x;
        const edge = Math.abs(light[index + 1] - light[index - 1]) + Math.abs(light[index + width] - light[index - width]);
        columns[x] += (edge + 0.3 * color[index]) * rowWeight;
      }
    }
    return columns;
  }

  /* 창 폭(span)으로 훑어 무게가 가장 큰 자리의 가운데(비율). 가운데에서 멀수록 조금 깎는다. */
  function bestWindow(columns, span) {
    let best = -1;
    let center = 0.5;
    for (let start = 0; start + span <= columns.length; start += 1) {
      const middle = (start + span / 2) / columns.length;
      const sum = columns.slice(start, start + span).reduce((total, value) => total + value, 0) * (1 - FOCUS_CENTER_PULL * Math.abs(middle - 0.5));
      if (sum > best) {
        best = sum;
        center = middle;
      }
    }
    return center;
  }

  /* 그림 칸에서 창(가로 : 세로 = 그리는 크기의 비)을 center 자리로 잘라 꽉 채운다. */
  function drawArt(context, bitmap, box, center, size) {
    const artLeft = bitmap.width * box.left;
    const artWidth = bitmap.width * (box.right - box.left);
    const artHeight = bitmap.height * (box.bottom - box.top);
    const takeWidth = Math.min(artWidth, (artHeight * size.width) / size.height);
    const sourceLeft = Math.max(artLeft, Math.min(artLeft + artWidth - takeWidth, artLeft + artWidth * center - takeWidth / 2));
    context.imageSmoothingQuality = 'high';
    context.drawImage(bitmap, sourceLeft, bitmap.height * box.top, takeWidth, artHeight, 0, 0, size.width, size.height);
  }

  /* 네모난 그림이 아니라 어둠 속에서 떠오른 것처럼: 가장자리를 둥글게 흐리고 아래는 더 길게 흐린다. */
  function fadeEdges(context, { width, height }) {
    context.globalCompositeOperation = 'destination-in';
    const round = context.createRadialGradient(width / 2, height * 0.46, width * 0.2, width / 2, height * 0.46, width * 0.6);
    round.addColorStop(0, 'rgba(0,0,0,1)');
    round.addColorStop(0.62, 'rgba(0,0,0,0.92)');
    round.addColorStop(1, 'rgba(0,0,0,0)');
    context.fillStyle = round;
    context.fillRect(0, 0, width, height);
    const bottom = context.createLinearGradient(0, height * 0.72, 0, height);
    bottom.addColorStop(0, 'rgba(0,0,0,1)');
    bottom.addColorStop(1, 'rgba(0,0,0,0)');
    context.fillStyle = bottom;
    context.fillRect(0, 0, width, height);
    context.globalCompositeOperation = 'source-over';
  }

  /* 뒤에 옅은 핏빛 기운 — 밝은 배경 · 어두운 배경 어디서든 윤곽이 보이게. */
  function addAura(context, { width, height }) {
    context.globalCompositeOperation = 'destination-over';
    const aura = context.createRadialGradient(width / 2, height * 0.5, width * 0.25, width / 2, height * 0.5, width * 0.62);
    aura.addColorStop(0, 'rgba(120,16,28,0.55)');
    aura.addColorStop(1, 'rgba(120,16,28,0)');
    context.fillStyle = aura;
    context.fillRect(0, 0, width, height);
    context.globalCompositeOperation = 'source-over';
  }

  /* 웹툴 화자로 쓸 모양: { img(채팅 초상), stands(대사창 스탠딩) }. 그 이름의 적 카드가 없으면 null. */
  function speakerOf(table, name) {
    const code = codeOf(table, name);
    if (!code) {
      return null;
    }
    const url = standOf(code);
    return { code, img: url, stands: url ? [{ label: '', src: url, point: 0, kind: 'foe' }] : [] };
  }

  return { onBoard, speakerOf };
})();
