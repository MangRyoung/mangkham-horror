/* 판 위 적의 스탠딩 그림. 12-13 망령 「GM 으로 진행할 때 화자 변경 좀 편했으면 좋겠고 몬스터들도 스탠딩 느낌이 좀 있음 좋겠는데」:
   적 카드의 그림 칸(아컴호러 적 카드는 그림이 카드 아래쪽에 있다)을 잘라, 웹툴 대사창(rp_ui battleSay)에 세울 그림을 이 브라우저에서 만든다.
   저장 · 업로드하지 않는다 — blob 주소라 그 화면의 기억에만 있고, 화면마다 같은 카드 그림에서 같은 그림을 만든다.
   웹툴에서 그 이름의 엑스트라 · 관계도 인물에 스탠딩을 올려 두면 그것이 먼저다(rp_ui charOf) — 이것은 올린 그림이 없을 때의 기본. */
MKH.foeart = (function () {
  /* 적 카드 한 칸 안의 그림 자리(카드 폭 · 높이에 대한 비율). 코어 식인귀 · 던위치 잡아채는 공포의 존재 · 카르코사 왕실의 특사로 맞춤(12-13). */
  const ART_BOX = { left: 0.03, top: 0.585, right: 0.97, bottom: 0.945 };
  /* 만드는 그림의 크기 — 대사창 스탠딩 칸은 높이가 정해져 있고 폭은 그림 비율을 따르므로 조사자 스탠딩보다 조금만 넓게(5 : 6). */
  const OUT_WIDTH = 500;
  const OUT_HEIGHT = 600;
  /* 그림이 다 만들어지면 화면(화자 줄 · 대사창 · 채팅 초상)을 한 번 다시 그린다 — 여러 장이 한꺼번에 되면 한 번만. */
  const REDRAW_DELAY = 300;
  const urls = new Map();
  const jobs = new Map();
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
    if (urls.has(code)) {
      return urls.get(code);
    }
    if (!jobs.has(code)) {
      jobs.set(
        code,
        make(code)
          .then((url) => urls.set(code, url))
          .catch(() => urls.set(code, ''))
          .then(redrawSoon),
      );
    }
    return '';
  }

  function redrawSoon() {
    clearTimeout(redrawTimer);
    redrawTimer = setTimeout(() => {
      window.OM_APP.renderScene();
      const speakerButton = document.getElementById('chatAs');
      if (speakerButton && speakerButton._fill) {
        speakerButton._fill();
      }
    }, REDRAW_DELAY);
  }

  async function make(code) {
    const image = MKH.data.imageOf(code);
    const blob = image ? await MKH.cardimg.blob(image, true) : null;
    if (!blob) {
      return '';
    }
    const bitmap = await createImageBitmap(blob);
    try {
      const canvas = new OffscreenCanvas(OUT_WIDTH, OUT_HEIGHT);
      drawArt(canvas.getContext('2d'), bitmap);
      fadeEdges(canvas.getContext('2d'));
      addAura(canvas.getContext('2d'));
      return URL.createObjectURL(await canvas.convertToBlob({ type: 'image/webp', quality: 0.9 }));
    } finally {
      bitmap.close();
    }
  }

  /* 그림 칸의 가운데를 꽉 채워 그린다(괴물은 대개 그림 가운데에 있다). */
  function drawArt(context, bitmap) {
    const artWidth = bitmap.width * (ART_BOX.right - ART_BOX.left);
    const artHeight = bitmap.height * (ART_BOX.bottom - ART_BOX.top);
    const takeWidth = Math.min(artWidth, (artHeight * OUT_WIDTH) / OUT_HEIGHT);
    const sourceLeft = bitmap.width * ART_BOX.left + (artWidth - takeWidth) / 2;
    context.imageSmoothingQuality = 'high';
    context.drawImage(bitmap, sourceLeft, bitmap.height * ART_BOX.top, takeWidth, artHeight, 0, 0, OUT_WIDTH, OUT_HEIGHT);
  }

  /* 네모난 그림이 아니라 어둠 속에서 떠오른 것처럼: 가장자리를 둥글게 흐리고 아래는 더 길게 흐린다. */
  function fadeEdges(context) {
    context.globalCompositeOperation = 'destination-in';
    const round = context.createRadialGradient(OUT_WIDTH / 2, OUT_HEIGHT * 0.46, OUT_WIDTH * 0.2, OUT_WIDTH / 2, OUT_HEIGHT * 0.46, OUT_WIDTH * 0.62);
    round.addColorStop(0, 'rgba(0,0,0,1)');
    round.addColorStop(0.62, 'rgba(0,0,0,0.92)');
    round.addColorStop(1, 'rgba(0,0,0,0)');
    context.fillStyle = round;
    context.fillRect(0, 0, OUT_WIDTH, OUT_HEIGHT);
    const bottom = context.createLinearGradient(0, OUT_HEIGHT * 0.72, 0, OUT_HEIGHT);
    bottom.addColorStop(0, 'rgba(0,0,0,1)');
    bottom.addColorStop(1, 'rgba(0,0,0,0)');
    context.fillStyle = bottom;
    context.fillRect(0, 0, OUT_WIDTH, OUT_HEIGHT);
    context.globalCompositeOperation = 'source-over';
  }

  /* 뒤에 옅은 핏빛 기운 — 밝은 배경 · 어두운 배경 어디서든 윤곽이 보이게. */
  function addAura(context) {
    context.globalCompositeOperation = 'destination-over';
    const aura = context.createRadialGradient(OUT_WIDTH / 2, OUT_HEIGHT * 0.5, OUT_WIDTH * 0.25, OUT_WIDTH / 2, OUT_HEIGHT * 0.5, OUT_WIDTH * 0.66);
    aura.addColorStop(0, 'rgba(120,16,28,0.55)');
    aura.addColorStop(1, 'rgba(120,16,28,0)');
    context.fillStyle = aura;
    context.fillRect(0, 0, OUT_WIDTH, OUT_HEIGHT);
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

  return { onBoard, speakerOf, standOf };
})();
