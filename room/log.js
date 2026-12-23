/* 탁자가 웹툴 채팅에 남기는 줄을 카드로 꾸민다. 웹툴의 채팅 그리기가 연결 줄(js/mkh_link.js)을 거쳐 여기를 부른다 — 줄의 data.mkh 가 있을 때.
   12-09 망령 「로그 출력도 되게 하시고 그거 디자인도 꾸미시고」: 판정 · 조우 · 카드 내기 · 카드 사용 · 격파 · 단계를 종류별 카드로, 카드는 작은 그림과 함께.
   채팅 창은 shadow root 밖(웹툴 문서)이라 스타일은 css/roomlog.css 를 문서 머리에 따로 건다(이름은 모두 mkl- 로 시작). */
MKH.roomlog = (function () {
  const { escape } = MKH.text;
  const VERDICTS = { ok: '성공', bad: '실패', auto: '자동 실패' };

  function tokenChip(token) {
    const label = MKH.text.ICONS[token] || token.replace('-', '−');
    const url = MKH.auto.assets().chaos[token];
    if (url) {
      return `<img class="mkl-token img" src="${escape(url)}" alt="${escape(label)}" title="${escape(label)}">`;
    }
    return `<span class="mkl-token t-${escape(token.replace(/[^a-z_]/g, '') || 'num')}">${escape(label)}</span>`;
  }

  /* 카드의 작은 그림(자료가 아직 안 왔거나 그림이 없으면 이름만). 누르면 탁자의 크게 보기 창이 뜬다. */
  function thumb(code, back = false) {
    const ready = MKH.data.state.sced && MKH.data.imageOf(code);
    return ready ? `<span class="mkl-thumb" data-mkh-zoom="${escape(code)}">${MKH.locmap.sprite(code, { back })}</span>` : '';
  }

  function face(image) {
    return image ? `<span class="mkl-face" style="background-image:url('${escape(encodeURI(image))}')"></span>` : '';
  }

  function head(label, extra = '') {
    return `<div class="mkl-head"><b>${escape(label)}</b>${extra}</div>`;
  }

  /* 12-14 (테스트 플레이): 자동 실패인데 「토큰 0 · 합 2」로 적혀 헷갈렸다 — 자동 실패는 토큰 칸을 「—」, 합을 0 으로(규칙대로). 판정 띠(testview.js panelHtml)도 같이. */
  function testCard(log) {
    const parts = [
      [log.skill, log.base],
      ['올린 카드', '+' + log.icons],
      ['보정', (log.mod >= 0 ? '+' : '−') + Math.abs(log.mod)],
      ['토큰', log.verdict === 'auto' ? '—' : log.tokenSum],
    ].map(([label, value]) => `<span class="mkl-part"><small>${escape(label)}</small><b>${escape(value)}</b></span>`);
    return (
      `<div class="mkl mkl-test v-${escape(log.verdict)}">` +
      head(log.label, log.target ? `<span class="mkl-sub">${escape(log.target)}</span>` : '') +
      `<div class="mkl-who">${face(log.img)}<b>${escape(log.who)}</b><span class="mkl-tokens">${log.tokens.map(tokenChip).join('')}</span></div>` +
      `<div class="mkl-sum">${parts.join('')}<span class="mkl-total"><small>합</small><b>${log.verdict === 'auto' ? 0 : log.total}</b></span>` +
      `<span class="mkl-vs">대</span><span class="mkl-part"><small>난이도</small><b>${log.difficulty}</b></span>` +
      `<span class="mkl-verdict">${VERDICTS[log.verdict]}</span></div></div>`
    );
  }

  /* 카드가 나오는 줄(조우 · 카드 내기 · 카드 사용 · 격파): items = [{ code, name, who, note }] */
  /* 12-09 09:11 망령 「로그 꼬라지 왜 이래 효과는 왜 안 내보내고」: 카드 줄에 그 카드의 특성, 적이면 수치, 그리고 효과 글(한국어 글이나 팀 번역이 있을 때)을 같이 적는다.
     한국어 글이 없는 조우 카드는 그림을 크게 두어 그림에서 읽게 한다(누르면 더 크게). */
  /* 12-09 09:56 망령 「이것도 좀 꾸며봐 … 아이콘도 멀쩡하게 다 잘 있는데 왜 굳이 이렇게 적어놓는 거야」: 적의 수치는 글 대신 기호 딱지로 —
     전투 · 회피는 능력 기호(기호 글꼴), 체력 · 피해 · 공포는 TTS 토큰 그림. [종류, 기호(글꼴 글자 또는 그림 이름), 값] */
  const SKILL_LETTERS = { combat: 'c', agility: 'a' };

  function statChip(kind, label, value) {
    const url = MKH.auto.assets()[kind];
    const icon = SKILL_LETTERS[kind] ? `<i class="mkl-ai s-${kind}">${SKILL_LETTERS[kind]}</i>` : url ? `<img src="${escape(url)}" alt="">` : '';
    return `<span class="mkl-stat k-${kind}" title="${escape(label)}">${icon}<b>${escape(value == null ? '—' : value)}</b></span>`;
  }

  function enemyLine(card) {
    if (card.type_code !== 'enemy') {
      return '';
    }
    const attack =
      (card.enemy_damage ? statChip('damage', '공격 — 피해', card.enemy_damage) : '') +
      (card.enemy_horror ? statChip('horror', '공격 — 공포', card.enemy_horror) : '');
    return (
      '<span class="mkl-stats">' +
      statChip('combat', '전투', card.enemy_fight) +
      `<span class="mkl-stat k-health" title="체력"><small>체력</small><b>${escape(card.health == null ? '—' : card.health)}</b></span>` +
      statChip('agility', '회피', card.enemy_evade) +
      (attack ? `<span class="mkl-attack"><small>공격</small>${attack}</span>` : '') +
      '</span>'
    );
  }

  function effectHtml(code) {
    const card = MKH.data.card(code) || {};
    const text = MKH.roomdialogs ? MKH.roomdialogs.cardText(code) : '';
    const traits = card.traits ? `<span class="mkl-traits">${escape(card.traits)}</span>` : '';
    return traits + enemyLine(card) + (text ? `<div class="mkl-effect">${MKH.text.markup(text)}</div>` : '');
  }

  function cardsCard(log) {
    const rows = log.items.map(
      (item) =>
        `<div class="mkl-row">${thumb(item.code)}<div class="mkl-rowtext"><b>${escape(item.name)}</b>` +
        `<small>${escape([item.who, item.note].filter(Boolean).join(' · '))}</small>${effectHtml(item.code)}</div></div>`,
    );
    return `<div class="mkl mkl-cards k-${escape(log.tone || 'plain')}">${head(log.head)}${rows.join('')}</div>`;
  }

  /* 12-10 08:52 망령 「이런 것도...」: 단계 줄은 채팅을 가르는 띠로 — 라운드 메달 · 단계 이름 · 네 단계 칸, 단계마다 색(신화 보라 · 조사 초록 · 적 빨강 · 정비 금). */
  function phaseCard(log) {
    const names = MKH.tablestate.PHASES;
    const steps = names.map((name, index) => `<span class="${index === log.phase ? 'on' : ''}">${name}</span>`);
    return (
      `<div class="mkl mkl-phase p-${log.phase}"><span class="mkl-round"><small>라운드</small><b>${log.round}</b></span>` +
      `<div class="mkl-phasebody"><b class="mkl-phasename">${escape(names[log.phase] || '')} 단계</b><div class="mkl-steps">${steps.join('')}</div></div></div>`
    );
  }

  function tokenCard(log) {
    return `<div class="mkl mkl-line t-plain"><span class="mkl-tag">혼돈 토큰</span><div class="mkl-who">${tokenChip(log.token)}</div></div>`;
  }

  /* 12-10 08:51 망령 「이런거 ui도 좀 꾸며봐」: 한 줄 카드는 머리에 따라 색 · 딱지를 달리한다(카드 이동 · 카드 내기 · 적 · 시나리오 · 되돌림). 표에 없는 머리는 기본 금색. */
  const LINE_TONES = {
    '카드 이동': 'move',
    '카드 내기': 'play',
    '카드 플레이': 'play',
    '카드 사용': 'play',
    '적의 공격': 'foe',
    '적 단계': 'foe',
    격파: 'foe',
    시나리오: 'scene',
    '시나리오 끝': 'scene',
    아컴호러: 'scene',
    되돌림: 'undo',
  };

  function lineCard(log) {
    const tone = LINE_TONES[log.head] || 'plain';
    return `<div class="mkl mkl-line t-${tone}"><span class="mkl-tag">${escape(log.head)}</span><p>${escape(log.text)}</p></div>`;
  }

  /* 카드 이동(says.moves): 줄마다 옮긴 카드의 작은 그림 + 글. 그림이 없는 줄(뽑은 카드처럼 가려진 것)은 글만. */
  function movesCard(log) {
    const rows = log.items.map(
      (item) =>
        `<div class="mkl-move">${item.img ? `<span class="mkl-moveface" title="${escape(item.who || '')}">${face(item.img)}</span>` : ''}` +
        `${item.code ? thumb(item.code) : ''}<p>${escape(item.text)}</p>${item.at ? `<span class="mkl-moveat">${thumb(item.at, item.atBack)}</span>` : ''}</div>`,
    );
    return `<div class="mkl mkl-line mkl-moves t-move"><span class="mkl-tag">카드 이동</span><div class="mkl-movelist">${rows.join('')}</div></div>`;
  }

  /* 12-10 00:04 망령 「자동 처리된 건 로그로 출력시키고(ui 디자인도 꾸며놔)」: 탁자가 대신 한 일을 톱니 딱지가 달린 푸른 카드로. */
  function autoCard(log) {
    const rows = log.lines.map((line) => `<li>${escape(line)}</li>`).join('');
    return `<div class="mkl mkl-auto">${head('자동 처리', '<span class="mkl-sub">탁자가 규칙대로 대신 했어요</span>')}<ul>${rows}</ul><small>틀렸으면 탁자 위 「자동 처리」 띠의 「되돌리기」를 눌러요.</small></div>`;
  }

  /* 줄의 종류 → 그리는 함수 */
  const KINDS = { test: testCard, cards: cardsCard, phase: phaseCard, token: tokenCard, line: lineCard, moves: movesCard, auto: autoCard };

  /* 웹툴 채팅이 부른다. 모르는 종류면 null 을 돌려 웹툴의 보통 글 줄로 나가게 한다. */
  function card(data) {
    const draw = KINDS[(data.mkh || {}).kind];
    return draw ? draw(data.mkh) : null;
  }

  /* 채팅 카드의 작은 그림을 누르면 크게 보기(탁자가 화면에 붙어 있을 때만 — 창이 탁자 묶음 안에 있다). */
  function onClick(event) {
    const target = event.target.closest('[data-mkh-zoom]');
    if (target && MKH.dom.byId('roomDialog').isConnected) {
      MKH.roomdialogs.open('zoom', { code: target.dataset.mkhZoom });
    }
  }

  /* 문서 머리에 거는 것: 채팅 카드 스타일과, 기호 글꼴(shadow root 안의 @font-face 는 듣지 않아 문서에 건다).
     글꼴은 ArkhamDB 의 기호 글꼴(fonts/arkham-icons.woff) — TTS 모드에 든 같은 글꼴은 TTS 전용 묶음이라 웹에서 못 읽는다. */
  function init(styleUrl, fontUrl) {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = styleUrl;
    document.head.appendChild(link);
    const style = document.createElement('style');
    style.textContent = `@font-face{font-family:'ArkhamIcons';src:url('${fontUrl}') format('woff');font-display:block}`;
    document.head.appendChild(style);
    document.addEventListener('click', onClick);
  }

  return { card, init };
})();
