/* 커스텀 카드를 카드 틀 그림 위에 그린다(canvas). 편집 칸은 js/cardedit.js, 이 조각은 그리기만 한다.
   12-09 14:22 망령 「이거 참고해서 잘~ 다듬어가지고 커스텀 카드 제작기 기능도 추가해둬」: 망령 님이 준 카드 편집기(ArkhamCardEditor)의 틀을
   tools/build_cardart.py 가 data/cardart.json(자리) + img/cardart/(틀 그림)으로 옮겨 두었다. 좌표는 모두 원본(폭 1000) 기준이고 그릴 때 줄인다.
   틀이 있는 종류: 자산 · 이벤트 · 능력 + 약점 자산 · 이벤트 · 능력 · 음모(표 TEMPLATES). 그 밖의 종류(조사자 · 이야기 · 열쇠 …)는 글 카드로만 보인다.
   12-09 15:53 망령 「자」(조우 카드 틀 PSD): 시나리오 카드 — 적 · 음모 · 장소 · 주요사건 · 주요목적 — 도 틀에 그린다. 이 틀들은 직업 색이 없고(틀 그림 `plain`),
   수치는 그림이 아니라 글자로 그리며(틀 자료의 numbers), 효과 글은 틀 자료의 body 네모에 흘린다. 주요사건 · 주요목적은 가로 카드(1400 × 1000)다.
   글꼴: 원본 편집기의 한양 · 산돌 글꼴은 상용이라 싣지 않는다 — 공개 글꼴(표 FONTS, 구글 글꼴)로 그리고 기호는 저장소의 ArkhamIcons 글꼴로 그린다. */
MKH.cardart = (function () {
  const UNIT = 1000;
  /* 카드 종류 → 틀 이름(일반) · 약점일 때의 틀 이름. */
  const TEMPLATES = {
    asset: ['asset', 'weak_asset'],
    event: ['event', 'weak_event'],
    skill: ['skill', 'weak_skill'],
    treachery: ['treachery', 'weak_treachery'],
    enemy: ['enemy', 'enemy'],
    location: ['location', 'location'],
    agenda: ['agenda', 'agenda'],
    act: ['act', 'act'],
  };
  const WEAK_OWNERS = { basicweakness: 'basic', weakness: 'weak' };
  /* 일러스트가 들어갈 자리(틀의 뚫린 창을 넉넉히 덮는 네모): [x0, y0, x1, y1]. 틀 그림 밑에 깔린다. */
  const ART_BOX = {
    asset: [0, 60, 1000, 800],
    weak_asset: [0, 60, 1000, 800],
    event: [0, 0, 1000, 800],
    weak_event: [0, 0, 1000, 800],
    skill: [120, 40, 1000, 940],
    weak_skill: [120, 40, 1000, 990],
    weak_treachery: [0, 0, 1000, 800],
    treachery: [0, 0, 1000, 830],
    enemy: [0, 700, 1000, 1400],
    location: [0, 90, 1000, 800],
    agenda: [0, 0, 660, 1000],
    act: [760, 0, 1400, 1000],
  };
  /* 효과 글 네모(body)에서 읽을거리가 효과 글보다 먼저 오는 틀(주요사건 · 주요목적 앞면). */
  const FLAVOR_FIRST = ['agenda', 'act'];
  /* 틀의 종류 이름표 글: 주요사건 · 주요목적은 「주요사건 1a」처럼 단계와 같이 적는다. */
  const KIND_WORDS = { agenda: '주요사건', act: '주요목적' };
  /* 글자로 그리는 수치: 틀 자료의 numbers 열쇠 = 카드의 칸 이름. 없으면 「–」, −2 는 「X」. */
  const NUMBER_X = -2;
  const FONT_SHEET = 'https://fonts.googleapis.com/css2?family=Noto+Serif+KR:wght@500;700&family=Song+Myung&display=swap';
  const FONTS = { name: '"Song Myung", "Noto Serif KR", serif', body: '"Noto Serif KR", "Song Myung", serif', icon: 'ArkhamIcons' };
  const FONT_WAIT = 2500;
  const MIN_TEXT = 19;
  const LINE = 1.3;
  const PARAGRAPH_GAP = 0.38;
  const NAME_EDGE = 150;
  const MAX_ICONS = 6;
  const MAX_STAT = 15;
  const MAX_COST = 19;
  const MAX_LEVEL = 5;
  const MAX_PIPS = 5;
  let db = null;
  let fontsAsked = null;
  const pictures = new Map();

  /* 이 카드를 틀에 그릴 수 있나: 틀 이름, 없으면 ''. */
  function templateOf(card) {
    const pair = TEMPLATES[card.type_code];
    return pair ? pair[WEAK_OWNERS[card.subtype_code] ? 1 : 0] || '' : '';
  }

  function ownerOf(card) {
    return WEAK_OWNERS[card.subtype_code] || card.faction_code || 'neutral';
  }

  function costKey(card) {
    if (card.cost === -2) {
      return 'X';
    }
    return card.cost == null ? '-' : String(Math.min(MAX_COST, card.cost));
  }

  /* 틀(부제 띠가 있는 틀)이 없는 종류는 부제 없는 틀로. */
  function frameKeys(card, group) {
    const owner = group[ownerOf(card)] ? ownerOf(card) : 'plain';
    return [card.subname && group[owner + '_sub'] ? owner + '_sub' : owner];
  }

  /* 적의 피해 · 공포 점: 값만큼(1 ~ 5). */
  function pipKeys(field) {
    return (card) => Array.from({ length: Math.min(MAX_PIPS, card[field] || 0) }, (unused, at) => String(at + 1));
  }

  /* 0레벨은 레벨 점 자리를 덮는 딱지 하나(직업별 딱지가 있으면 그것), 1 ~ 5레벨은 점을 그만큼. */
  function levelKeys(card, group) {
    const level = Math.min(MAX_LEVEL, card.xp || 0);
    const zero = 'zero_' + ownerOf(card);
    return level ? Array.from({ length: level }, (unused, at) => 'pip' + (at + 1)) : [group[zero] ? zero : 'zero'];
  }

  function statKeys(field) {
    return (card) => {
      if (card.health == null && card.sanity == null) {
        return [];
      }
      return [card[field] == null ? '-' : String(Math.min(MAX_STAT, card[field]))];
    };
  }

  function slotKey(at) {
    return (card) => [String(card.slot || '').split('. ')[at] || ''];
  }

  function skillList(card) {
    return MKH.text.SKILLS.flatMap((skill) => Array(card['skill_' + skill] || 0).fill(skill)).slice(0, MAX_ICONS);
  }

  function iconKeys(at) {
    return (card) => {
      const skill = skillList(card)[at];
      return skill ? ['frame_' + (WEAK_OWNERS[card.subtype_code] ? 'weak' : ownerOf(card)), skill] : [];
    };
  }

  /* 그리는 차례 표: [묶음 이름, 그 묶음에서 그릴 그림의 열쇠들을 내는 함수(카드, 묶음)]. 틀에 그 묶음 · 열쇠가 없으면 건너뛴다(능력 카드에는 비용이 없다). */
  const LAYERS = [
    ['frame', frameKeys],
    ['level', levelKeys],
    ['cost', (card) => [costKey(card)]],
    ...Array.from({ length: MAX_ICONS }, (unused, at) => ['icon' + (at + 1), iconKeys(at)]),
    ['slot1', slotKey(0)],
    ['slot2', slotKey(1)],
    ['health', statKeys('health')],
    ['sanity', statKeys('sanity')],
    ['damage', pipKeys('enemy_damage')],
    ['horror', pipKeys('enemy_horror')],
  ];

  function placements(card, template) {
    return LAYERS.flatMap(([name, keysOf]) => {
      const group = template.groups[name];
      return group
        ? keysOf(card, group)
            .map((key) => group[key])
            .filter(Boolean)
        : [];
    });
  }

  async function ready() {
    db = db || (await MKH.data.fetchJson('cardart'));
    return db;
  }

  function picture(source, crossOrigin) {
    const key = source + '|' + crossOrigin;
    if (!pictures.has(key)) {
      pictures.set(
        key,
        new Promise((resolve) => {
          const image = new Image();
          if (crossOrigin) {
            image.crossOrigin = 'anonymous';
          }
          image.onload = () => resolve(image);
          image.onerror = () => resolve(null);
          image.src = source;
        }),
      );
    }
    return pictures.get(key);
  }

  /* 일러스트: 주소 글(data:)은 그대로, 올려 둔 주소는 그림을 꺼내 쓸 수 있게(PNG 저장) 허락을 물어 받고, 안 되면 보기만 되게 그냥 받는다. */
  async function artPicture(source) {
    if (source.startsWith('data:')) {
      return picture(source, false);
    }
    return (await picture(source, true)) || picture(source, false);
  }

  /* 글꼴은 문서에 건다(shadow root 안의 @font-face 는 듣지 않는다). 카드에 쓰인 글자를 알려 그 글자가 든 조각만 받는다. 늦으면 기다리지 않는다. */
  function askFonts() {
    if (!fontsAsked) {
      const sheet = document.createElement('link');
      sheet.rel = 'stylesheet';
      sheet.href = FONT_SHEET;
      document.head.appendChild(sheet);
      const icons = new FontFace(FONTS.icon, 'url(' + MKH.config.base + 'fonts/arkham-icons.woff)');
      document.fonts.add(icons);
      fontsAsked = Promise.all([icons.load().catch(() => null), new Promise((resolve) => (sheet.onload = sheet.onerror = resolve))]);
    }
    return fontsAsked;
  }

  async function fontsFor(card) {
    const sample = [card.name, card.subname, card.traits, card.text, card.flavor].filter(Boolean).join(' ') || '가';
    const wanted = ['500 30px ' + FONTS.body, '700 30px ' + FONTS.body, '30px ' + FONTS.name].map((font) => document.fonts.load(font, sample));
    const waited = askFonts().then(() => Promise.all(wanted));
    await Promise.race([waited.catch(() => null), new Promise((resolve) => setTimeout(resolve, FONT_WAIT))]);
  }

  /* ── 글 ── */
  function fontOf(size, bold, italic, family = FONTS.body) {
    return (italic ? 'italic ' : '') + (bold ? '700 ' : '500 ') + size + 'px ' + family;
  }

  /* 카드 글 한 문단 → 조각들 [{ text, bold, italic, icon }]. 표기는 화면 글(text.markup)과 같다: <b> · <i> · [[특성]] · [기호]. */
  function runsOf(paragraph) {
    const runs = [];
    const state = { bold: false, italic: false };
    const pattern = /<(\/?)(b|i|em|strong)>|\[\[([^\]]+)\]\]|\[([a-z_]+)\]/g;
    let from = 0;
    const push = (text, extra) => text && runs.push(Object.assign({ text, bold: state.bold, italic: state.italic }, extra));
    paragraph.replace(pattern, (whole, closing, tag, trait, symbol, at) => {
      push(paragraph.slice(from, at));
      from = at + whole.length;
      if (tag) {
        state[tag === 'b' || tag === 'strong' ? 'bold' : 'italic'] = !closing;
      } else if (trait) {
        push(trait, { bold: true, italic: true });
      } else if (MKH.text.GLYPHS[symbol]) {
        push(MKH.text.GLYPHS[symbol], { icon: true });
      } else {
        push(MKH.text.ICONS[symbol] || symbol, { bold: true });
      }
      return whole;
    });
    push(paragraph.slice(from));
    return runs;
  }

  /* 조각을 낱말로 쪼개 폭을 잰다. 띄어쓰기에서만 줄을 바꾼다(한글 낱말이 중간에서 끊기지 않게). */
  function wordsOf(context, runs, size) {
    return runs.flatMap((run) => {
      const font = run.icon ? size + 'px ' + FONTS.icon : fontOf(size, run.bold, run.italic);
      context.font = font;
      return run.text
        .split(/(\s+)/)
        .filter(Boolean)
        .map((text) => ({ text, font, space: /^\s+$/.test(text), width: context.measureText(text).width }));
    });
  }

  function linesOf(words, width) {
    const lines = [[]];
    let used = 0;
    words.forEach((word) => {
      if (used + word.width > width && used > 0 && !word.space) {
        lines.push([]);
        used = 0;
      }
      if (word.space && used === 0) {
        return;
      }
      lines[lines.length - 1].push(word);
      used += word.width;
    });
    return lines;
  }

  /* 글 한 덩이를 그 크기로 줄 나눔한다: { lines[[낱말]], height } — 문단 사이는 조금 띄운다. */
  function layout(context, raw, size, width) {
    const paragraphs = String(raw || '')
      .split('\n')
      .filter((paragraph) => paragraph.trim());
    const blocks = paragraphs.map((paragraph) => linesOf(wordsOf(context, runsOf(paragraph), size), width));
    const lineCount = blocks.reduce((sum, block) => sum + block.length, 0);
    return { blocks, size, height: lineCount * size * LINE + Math.max(0, blocks.length - 1) * size * PARAGRAPH_GAP };
  }

  function drawLayout(context, laid, left, top, width, centered) {
    let y = top;
    context.textBaseline = 'alphabetic';
    context.textAlign = 'left';
    laid.blocks.forEach((block) => {
      block.forEach((line) => {
        const lineWidth = line.reduce((sum, word) => sum + word.width, 0);
        let x = centered ? left + (width - lineWidth) / 2 : left;
        line.forEach((word) => {
          context.font = word.font;
          context.fillText(word.text, x, y + laid.size);
          x += word.width;
        });
        y += laid.size * LINE;
      });
      y += laid.size * PARAGRAPH_GAP;
    });
  }

  /* 한 줄 글(이름 · 부제 · 특성): 자리에 맞춰, 넘치면 글자를 줄인다. */
  function drawLine(context, text, spot, family, bold, italic, maxWidth) {
    if (!text || !spot) {
      return;
    }
    const [left, top, right, bottom] = spot.box;
    const centered = spot.align === 'center';
    let size = spot.size;
    context.font = fontOf(size, bold, italic, family);
    while (size > MIN_TEXT && context.measureText(text).width > maxWidth) {
      size -= 1;
      context.font = fontOf(size, bold, italic, family);
    }
    context.textAlign = centered ? 'center' : 'left';
    context.textBaseline = 'middle';
    context.fillText(text, centered ? (left + right) / 2 : left, (top + bottom) / 2);
  }

  /* 이름이 쓸 수 있는 폭: 가운데 맞춤이면 양쪽 딱지(비용 · 직업)를 피하고, 왼쪽 맞춤이면 오른쪽 끝까지. */
  function nameWidth(spot) {
    const [left, , right] = spot.box;
    const center = (left + right) / 2;
    return spot.align === 'center' ? 2 * Math.min(center - NAME_EDGE, UNIT - NAME_EDGE - center) : UNIT - NAME_EDGE + 40 - left;
  }

  /* 효과 글과 읽을거리: 효과 글 자리의 위에서 읽을거리 자리의 아래까지를 쓴다. 넘치면 들어갈 때까지 글자를 줄인다. */
  function drawBody(context, card, texts) {
    const [left, top, right] = texts.text.box;
    const bottom = texts.flavor.box[3];
    const width = right - left;
    let size = texts.text.size;
    let body = layout(context, card.text, size, width);
    let flavor = layout(context, card.flavor ? '<i>' + card.flavor.replace(/\n/g, '</i>\n<i>') + '</i>' : '', Math.round(size * 0.78), width * 0.86);
    while (size > MIN_TEXT && body.height + (flavor.height ? flavor.height + size * 0.5 : 0) > bottom - top) {
      size -= 1;
      body = layout(context, card.text, size, width);
      flavor = layout(context, card.flavor ? '<i>' + card.flavor.replace(/\n/g, '</i>\n<i>') + '</i>' : '', Math.round(size * 0.78), width * 0.86);
    }
    drawLayout(context, body, left, top, width, false);
    drawLayout(context, flavor, left + width * 0.07, bottom - flavor.height, width * 0.86, true);
  }

  function drawIllustrator(context, card, texts) {
    if (card.illustrator && texts.illustrator) {
      context.fillStyle = '#fff';
      drawLine(context, 'Illus. ' + card.illustrator, texts.illustrator, FONTS.body, false, false, 420);
    }
  }

  function drawTexts(context, card, texts) {
    context.fillStyle = '#000';
    drawLine(context, MKH.text.plainName(card.name), texts.name, FONTS.name, false, false, nameWidth(texts.name));
    drawLine(context, card.subname, texts.subname, FONTS.body, true, false, 520);
    drawLine(context, card.traits, texts.traits, FONTS.body, true, true, 700);
    drawBody(context, card, texts);
    drawIllustrator(context, card, texts);
  }

  /* ── 시나리오 카드(틀 자료에 body 가 있는 틀) ── */
  const centered = (spot) => spot && Object.assign({}, spot, { align: 'center' });
  const flavorMarkup = (card) => (card.flavor ? '<i>' + card.flavor.replace(/\n/g, '</i>\n<i>') + '</i>' : '');

  /* 효과 글과 읽을거리를 body 네모에: 보통은 효과 글 위 · 읽을거리 맨 아래, FLAVOR_FIRST 틀은 읽을거리 위 · 효과 글 바로 아래. 넘치면 글자를 줄인다. */
  function drawBox(context, card, body, flavorFirst) {
    const [left, top, right, bottom] = body.box;
    const width = right - left;
    const fit = (size) => ({
      text: layout(context, card.text, size, width),
      flavor: layout(context, flavorMarkup(card), Math.round(size * 0.82), width * 0.9),
      gap: size * 0.6,
    });
    let size = body.size;
    let laid = fit(size);
    while (size > MIN_TEXT && laid.text.height + (laid.flavor.height ? laid.flavor.height + laid.gap : 0) > bottom - top) {
      size -= 1;
      laid = fit(size);
    }
    if (flavorFirst) {
      drawLayout(context, laid.flavor, left + width * 0.05, top, width * 0.9, false);
      drawLayout(context, laid.text, left, top + (laid.flavor.height ? laid.flavor.height + laid.gap : 0), width, false);
    } else {
      drawLayout(context, laid.text, left, top, width, false);
      drawLayout(context, laid.flavor, left + width * 0.05, bottom - laid.flavor.height, width * 0.9, true);
    }
  }

  /* 수치 하나: 네모 가운데에 흰 글자 + 검은 테. */
  function drawNumber(context, value, box) {
    const [left, top, right, bottom] = box;
    const text = value == null ? '–' : value === NUMBER_X ? 'X' : String(value);
    context.font = fontOf(Math.round((bottom - top) * 1.05), true, false, FONTS.name);
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.lineJoin = 'round';
    context.lineWidth = 9;
    context.strokeStyle = '#1b1b1b';
    context.strokeText(text, (left + right) / 2, (top + bottom) / 2 + 2);
    context.fillStyle = '#fff';
    context.fillText(text, (left + right) / 2, (top + bottom) / 2 + 2);
  }

  /* 주요사건 · 주요목적의 「주요사건 1a」: 종류 글과 단계 글 자리를 합친 가운데에. */
  function drawKind(context, card, texts) {
    if (!texts.kind || !KIND_WORDS[card.type_code]) {
      return;
    }
    const box = [texts.kind.box[0], texts.kind.box[1], texts.stage.box[2], texts.kind.box[3]];
    const label = KIND_WORDS[card.type_code] + ' ' + (card.stage || 1) + 'a';
    drawLine(context, label, { box, size: texts.kind.size, align: 'center' }, FONTS.body, true, false, 400);
  }

  function drawScenarioTexts(context, card, template, name) {
    const texts = template.texts;
    context.fillStyle = '#000';
    drawLine(context, MKH.text.plainName(card.name), centered(texts.name), FONTS.name, false, false, 560);
    drawLine(context, card.subname, centered(texts.subname), FONTS.body, true, false, 520);
    drawLine(context, card.traits, centered(texts.traits), FONTS.body, true, true, 700);
    drawKind(context, card, texts);
    drawBox(context, card, template.body, FLAVOR_FIRST.includes(name));
    drawLine(context, card.victory ? '승점 ' + card.victory + '점.' : '', centered(texts.victory), FONTS.body, true, false, 300);
    Object.entries(template.numbers).forEach(([field, box]) => drawNumber(context, card[field], box));
    drawIllustrator(context, card, texts);
  }

  /* 일러스트를 창에 꽉 차게 깔고(cover), 맞춘 값(card.artFit { x, y, zoom })만큼 키우고 민다. x · y 는 −1 ~ 1(남는 만큼의 비율). */
  function drawArt(context, image, box, fit = {}) {
    const [left, top, right, bottom] = box;
    const zoom = fit.zoom || 1;
    const scale = Math.max((right - left) / image.width, (bottom - top) / image.height) * zoom;
    const width = image.width * scale;
    const height = image.height * scale;
    const spareX = (width - (right - left)) / 2;
    const spareY = (height - (bottom - top)) / 2;
    context.save();
    context.beginPath();
    context.rect(left, top, right - left, bottom - top);
    context.clip();
    context.drawImage(image, left - spareX + (fit.x || 0) * spareX, top - spareY + (fit.y || 0) * spareY, width, height);
    context.restore();
  }

  /* 카드를 canvas 에 그린다(canvas 의 폭에 맞춰 줄인다 — 높이는 틀의 비율로 맞춘다). 틀이 없는 종류면 false. */
  async function paint(canvas, card) {
    const name = templateOf(card);
    if (!name) {
      return false;
    }
    const template = (await ready()).types[name];
    const placed = placements(card, template);
    const [frames, art] = await Promise.all([
      Promise.all(placed.map(([file]) => picture(MKH.config.base + 'img/cardart/' + file, false))),
      card.art ? artPicture(card.art) : null,
      fontsFor(card),
    ]);
    const [unitWidth, unitHeight] = template.canvas;
    canvas.height = Math.round((canvas.width * unitHeight) / unitWidth);
    const context = canvas.getContext('2d');
    context.setTransform(canvas.width / unitWidth, 0, 0, canvas.width / unitWidth, 0, 0);
    context.fillStyle = '#2a2d33';
    context.fillRect(0, 0, unitWidth, unitHeight);
    if (art) {
      drawArt(context, art, ART_BOX[name], card.artFit);
    }
    placed.forEach(([, x, y, width, height], at) => frames[at] && context.drawImage(frames[at], x, y, width, height));
    if (template.body) {
      drawScenarioTexts(context, card, template, name);
    } else {
      drawTexts(context, card, template.texts);
    }
    return true;
  }

  /* 가로 틀(주요사건 · 주요목적)인가. */
  function isWide(card) {
    return ['agenda', 'act'].includes(card.type_code);
  }

  /* 가로 카드를 세로 칸에 눕힌 그림으로(시계 방향 90°) — 공식 카드 그림 시트와 같은 모양이라 화면이 같은 식으로 돌려 세운다. */
  function laidDown(canvas) {
    const turned = document.createElement('canvas');
    turned.width = canvas.height;
    turned.height = canvas.width;
    const context = turned.getContext('2d');
    context.translate(turned.width, 0);
    context.rotate(Math.PI / 2);
    context.drawImage(canvas, 0, 0);
    return turned;
  }

  /* 카드 그림을 주소 글로: width 폭, type 'image/png' · 'image/webp'. 못 그리면(틀 없음 · 올려 둔 일러스트를 꺼낼 수 없음) 빈 글. */
  async function dataUrl(card, width, type, options = {}) {
    const canvas = document.createElement('canvas');
    canvas.width = options.laid && isWide(card) ? Math.round(width * 1.4) : width;
    if (!(await paint(canvas, card))) {
      return '';
    }
    try {
      return (options.laid && isWide(card) ? laidDown(canvas) : canvas).toDataURL(type, 0.86);
    } catch (error) {
      return '';
    }
  }

  /* 12-09 15:10 망령 「그림 저장소란게 DB에 올린다는거야? 그럼 용량 문제가 있지 않나」: 덱 목록 · 탁자에 보이는 커스텀 카드 그림은 저장하지 않는다 —
     카드 정보로 그 자리에서 그려 이 화면의 기억에만 둔다(카드가 바뀌면 지문이 달라져 다시 그린다). 그리는 동안은 빈 글을 돌려주고,
     다 그리면 화면의 `data-face="<카드 번호>"` 칸에 그림을 채운다. 틀이 없는 종류 · 꺼낼 수 없는 일러스트면 늘 빈 글(글 카드로 보인다). */
  const FACE_WIDTH = 500;
  const faces = new Map();

  /* 카드 그림에 드러나는 칸들의 지문(장수 · 구문 · 올린 때처럼 그림과 무관한 칸은 뺀다). */
  function stampOf(card) {
    const text = JSON.stringify(Object.assign({}, card, { at: 0, auto: 0, quantity: 0 }));
    let hash = 0;
    for (let at = 0; at < text.length; at += 1) {
      hash = (hash * 31 + text.charCodeAt(at)) | 0;
    }
    return String(hash);
  }

  function faceStyle(url) {
    return "background-image:url('" + url + "');background-size:100% 100%";
  }

  function fillFaces(code, url) {
    MKH.dom.all('[data-face="' + code + '"]').forEach((element) => {
      element.style.cssText += ';' + faceStyle(url);
      element.classList.remove('blank');
    });
  }

  function face(card) {
    if (!card || !templateOf(card)) {
      return '';
    }
    const stamp = stampOf(card);
    const known = faces.get(card.code);
    if (known && known.stamp === stamp) {
      return known.url;
    }
    const entry = { stamp, url: '' };
    faces.set(card.code, entry);
    dataUrl(card, FACE_WIDTH, 'image/webp', { laid: true })
      .then((url) => {
        entry.url = url;
        if (url && faces.get(card.code) === entry) {
          fillFaces(card.code, url);
        }
      })
      .catch(() => {});
    return '';
  }

  return { templateOf, paint, dataUrl, face, faceStyle, isWide };
})();
