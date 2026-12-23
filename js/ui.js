/* 여러 탭이 같이 쓰는 작은 화면 조각. */
MKH.ui = (function () {
  const { escape } = MKH.text;

  /* 고르는 딱지 줄. items: [[값, 글]], current: 지금 값. data-<name>="값" 으로 눌림을 알린다. html 이면 글을 그대로(안에서 만든 조각만). */
  function chips(name, items, current, html) {
    return (
      '<div class="chips">' +
      items
        .map(
          ([value, label]) =>
            '<button class="pick' +
            (value === current ? ' on' : '') +
            '" data-' +
            name +
            '="' +
            escape(value) +
            '">' +
            (html ? label : escape(label)) +
            '</button>',
        )
        .join('') +
      '</div>'
    );
  }

  /* 12-14 망령 「직업별 아이콘 있잖아 그것도 가져오고」: 직업 이름 앞에 직업 기호(ArkhamDB 기호 글꼴 — text.GLYPHS, 중립은 기호가 없다).
     글꼴은 문서에 건다(shadow root 안의 @font-face 는 듣지 않는다 — cardart.askFonts 와 같은 까닭). */
  let iconFontAdded = false;

  function addIconFont() {
    if (!iconFontAdded && window.FontFace) {
      iconFontAdded = true;
      document.fonts.add(new FontFace('ArkhamIcons', 'url(' + MKH.config.base + 'fonts/arkham-icons.woff)'));
    }
  }

  function factionIcon(code) {
    const glyph = MKH.text.GLYPHS[code];
    if (!glyph) {
      return '';
    }
    addIconFont();
    return '<i class="aicon ficon f-' + escape(code) + '" aria-hidden="true">' + glyph + '</i>';
  }

  /* 직업 기호 + 이름(HTML). */
  function factionLabel(code) {
    return factionIcon(code) + escape(MKH.data.nameOf('factions', code));
  }

  const FACTIONS = ['guardian', 'seeker', 'rogue', 'mystic', 'survivor', 'neutral'];

  function factionChips(name, current, withAll) {
    const items = FACTIONS.map((code) => [code, factionLabel(code)]);
    return chips(name, withAll ? [['', '전체']].concat(items) : items, current, true);
  }

  /* 자산 슬롯: [카드 자료의 슬롯 이름, 칸 수, 늘 보이는가]. 표에 없는 슬롯 · 슬롯 없는 자산은 「그 밖」 칸으로 간다.
     12-14 망령 「자산도 부위별 분류라던가. 아이콘이라던가」: 탁자(room/view.js) 매트의 슬롯 칸과 시트 · 한 장 보기의 자산 묶음이 같은 표 · 기호를 쓰도록 여기로 옮겼다. */
  const SLOTS = [
    ['손', 2, true],
    ['마법', 2, true],
    ['액세서리', 1, true],
    ['신체', 1, true],
    ['조력자', 1, true],
    ['타로', 1, false],
    ['머리', 1, false],
  ];
  const NO_SLOT = '그 밖';

  /* 카드가 차지하는 슬롯들: 「손 x2. 마법」 → [['손', 2], ['마법', 1]] */
  function slotsOf(card) {
    return String(card.slot || '')
      .split('.')
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => {
        const [name, times] = part.split(/\s*x\s*/);
        return [name, Number(times) || 1];
      });
  }

  /* 슬롯 기호(직접 그린 단색 그림 — TTS 의 슬롯 기호는 유니티 묶음 글꼴이라 가져올 수 없다). 12-09 망령 「여기에 자산별 아이콘들은 어디 갔어?」. 슬롯 이름 → SVG path */
  const SLOT_GLYPHS = {
    손: 'M8 11V5.5a1.5 1.5 0 013 0V10h.5V4a1.5 1.5 0 013 0v6h.5V5.5a1.5 1.5 0 013 0V14c0 4-2.5 7-6.5 7-3 0-4.6-1.4-6-3.8L3.2 13a1.5 1.5 0 012.6-1.5L8 14.5V11z',
    마법: 'M12 2l1.8 5.6L19 6l-2.6 4.8L22 12l-5.6 1.2L19 18l-5.2-1.6L12 22l-1.8-5.6L5 18l2.6-4.8L2 12l5.6-1.2L5 6l5.2 1.6L12 2zm0 7a3 3 0 100 6 3 3 0 000-6z',
    액세서리:
      'M12 2a4 4 0 014 4h-2a2 2 0 10-4 0H8a4 4 0 014-4zm-1.5 5h3l.5 2.2a6.5 6.5 0 11-4 0L10.5 7zm1.5 4.5a4 4 0 100 8 4 4 0 000-8zm0 1.7l.8 1.5 1.6.3-1.1 1.2.2 1.7-1.5-.7-1.5.7.2-1.7-1.1-1.2 1.6-.3.8-1.5z',
    신체: 'M8 3l2 1.5h4L16 3l5 3-2 4-2-1v12H7V9l-2 1-2-4 5-3z',
    조력자: 'M12 3a4 4 0 110 8 4 4 0 010-8zm0 10c4.4 0 8 2.2 8 5v3H4v-3c0-2.8 3.6-5 8-5z',
    타로: 'M6 2h12a1 1 0 011 1v18a1 1 0 01-1 1H6a1 1 0 01-1-1V3a1 1 0 011-1zm1 2v16h10V4H7zm5 3l1.3 3.2 3.2.3-2.4 2.2.7 3.3-2.8-1.7L9.2 16l.7-3.3-2.4-2.2 3.2-.3L12 7z',
    머리: 'M12 3c5 0 8 3.5 8 8v2h-3v-2a5 5 0 00-10 0v2H4v-2c0-4.500 3-8 8-8zm-6 12h12v2a4 4 0 01-4 4h-4a4 4 0 01-4-4v-2z',
  };

  function slotIcon(name) {
    const path = SLOT_GLYPHS[name];
    return path ? `<svg class="gi slotgi" viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="${path}"/></svg>` : '';
  }

  /* 자산들을 첫 슬롯으로 묶는다: [[슬롯 이름, 카드들]] — SLOTS 차례, 그다음 「그 밖」. 빈 묶음은 뺀다. */
  /* 카드가 놓이는 슬롯 칸: 첫 슬롯이 표에 있으면 그것, 아니면 「그 밖」. */
  function slotHome(card) {
    const first = (slotsOf(card)[0] || [])[0];
    return SLOTS.some(([name]) => name === first) ? first : NO_SLOT;
  }

  function bySlot(cards) {
    return SLOTS.map(([name]) => name)
      .concat(NO_SLOT)
      .map((name) => [name, cards.filter((card) => slotHome(card) === name)])
      .filter(([, own]) => own.length);
  }

  /* 숫자 단추: − 값 + . data-step="칸 이름" data-by="±1". */
  function stepper(field, value, label) {
    return (
      '<span class="stepper"><small>' +
      escape(label) +
      '</small><button class="ghost mini" data-step="' +
      field +
      '" data-by="-1">−</button>' +
      '<b>' +
      value +
      '</b><button class="ghost mini" data-step="' +
      field +
      '" data-by="1">+</button></span>'
    );
  }

  function debounce(run, wait) {
    let timer = 0;
    return (...args) => {
      clearTimeout(timer);
      timer = setTimeout(() => run(...args), wait);
    };
  }

  function matchesQuery(card, query) {
    if (!query) {
      return true;
    }
    const haystack = [card.name, card.name_en, card.subname, card.traits, card.text].join(' ').toLowerCase();
    return query
      .toLowerCase()
      .split(/\s+/)
      .every((word) => haystack.includes(word));
  }

  /* 고른 그림 파일을 긴 변 maxSide 로 줄여 webp(투명 유지) 주소 글로 돌려준다. */
  function readImage(file, maxSide, done) {
    const image = new Image();
    image.onload = () => {
      const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(image.width * scale);
      canvas.height = Math.round(image.height * scale);
      canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(image.src);
      done(canvas.toDataURL('image/webp', 0.85));
    };
    image.src = URL.createObjectURL(file);
  }

  /* 12-09 망령 「조사자 이미지 변경은 쉽게, 웹툴 스탠딩 기능도 넣어 둘 수 있게」.
     그림 칸 표: [칸 이름, 딱지, 설명, 줄일 긴 변]. 시트와 커스텀 조사자가 같이 쓴다. */
  const IMAGE_SLOTS = [
    ['portrait', '초상', '얼굴 그림 — 글 카드 머리 · 조사자 말 · 카드 뒷면', 480],
    ['standing', '스탠딩', '배경을 지운(누끼) 전신 그림 — 조사자 카드 앞면 · 웹툴 RP 화면', 1000],
  ];

  function imageSlotsHtml(doc) {
    const slots = IMAGE_SLOTS.map(([field, label, help]) => {
      const preview = doc[field] ? '<img src="' + escape(doc[field]) + '" alt="' + label + '">' : '<span class="hint">없음</span>';
      return (
        '<div class="imgslot"><div class="imgprev ' +
        field +
        '">' +
        preview +
        '</div><div class="imgctl"><b>' +
        label +
        '</b><span class="hint">' +
        help +
        '</span>' +
        '<div class="bar"><label class="filebtn">그림 고르기<input type="file" data-imgfile="' +
        field +
        '" accept="image/*" hidden></label>' +
        (doc[field] ? '<button class="ghost mini" data-imgclear="' + field + '">지우기</button>' : '') +
        '</div>' +
        '<input data-imgurl="' +
        field +
        '" placeholder="또는 그림 주소 붙여넣기" value="' +
        (doc[field] && !doc[field].startsWith('data:') ? escape(doc[field]) : '') +
        '"></div></div>'
      );
    });
    return '<div class="imgslots">' + slots.join('') + '</div>' + standRowsHtml(doc);
  }

  /* 표정 스탠딩: 이름 붙은 스탠딩을 여러 장(doc.stands = [{ label, src }]). 웹툴에서 표정을 바꿔 가며 말할 때 쓴다(「기본」은 위의 스탠딩 칸).
     12-09 망령 「표정 감정표현 기능도 쓰기 쉽게」: 이름을 「놀람」 · 「화남」처럼 감정 이름으로 지으면 웹툴이 그 감정의 움직임도 같이 낸다. */
  const STAND_SIDE = 1000;

  function standRowsHtml(doc) {
    const rows = (doc.stands || []).map(
      (stand, index) =>
        '<div class="standrow"><div class="imgprev standing">' +
        (stand.src ? '<img src="' + escape(stand.src) + '" alt="">' : '<span class="hint">없음</span>') +
        '</div><input data-standlabel="' +
        index +
        '" placeholder="표정 이름 (예: 놀람)" value="' +
        escape(stand.label || '') +
        '"><label class="filebtn">그림<input type="file" data-standfile="' +
        index +
        '" accept="image/*" hidden></label><button class="ghost mini" data-standdrop="' +
        index +
        '">지우기</button></div>',
    );
    return (
      '<div class="standrows"><b>표정 스탠딩</b><span class="hint">표정마다 한 장씩 — 웹툴 탁자의 「표정」 단추로 바꿔요</span>' +
      rows.join('') +
      '<button class="ghost mini" data-standadd="1">표정 더하기</button></div>'
    );
  }

  /* 표정 줄의 눌림 · 이름 고침 · 그림 고르기. 처리했으면 true. */
  function handleStandEvent(event, doc, changed) {
    const data = event.target.dataset;
    const stands = doc.stands || [];
    if (event.type === 'click' && data.standadd) {
      doc.stands = stands.concat([{ label: '', src: '' }]);
    } else if (event.type === 'click' && data.standdrop) {
      doc.stands = stands.filter((stand, index) => index !== Number(data.standdrop));
    } else if (event.type === 'change' && data.standlabel) {
      stands[Number(data.standlabel)].label = event.target.value.trim();
    } else if (event.type === 'change' && data.standfile && event.target.files[0]) {
      readImage(event.target.files[0], STAND_SIDE, (dataUrl) => {
        keepImage(dataUrl, 'standing')
          .then((kept) => {
            stands[Number(data.standfile)].src = kept;
            changed(doc);
          })
          .catch((error) => MKH.app.status(error.message));
      });
      return true;
    } else {
      return false;
    }
    changed(doc);
    return true;
  }

  /* 줄인 그림을 문서에 넣을 글로 바꾼다. 세션 노트 안에서는 그쪽 저장소에 올린 주소(문서 크기 한도 때문), 제작기 사이트에서는 주소 글 그대로. */
  function keepImage(dataUrl, field) {
    return MKH.store.uploadImage ? MKH.store.uploadImage(dataUrl, field) : Promise.resolve(dataUrl);
  }

  /* 그림 칸의 눌림 · 입력 · 파일 고르기를 처리한다. 바뀌면 changed(doc) 를 부른다. 처리했으면 true. */
  function handleImageEvent(event, doc, changed) {
    const data = event.target.dataset;
    if (handleStandEvent(event, doc, changed)) {
      return true;
    }
    if (event.type === 'click' && data.imgclear) {
      delete doc[data.imgclear];
      changed(doc);
    } else if (event.type === 'change' && data.imgfile && event.target.files[0]) {
      const maxSide = IMAGE_SLOTS.find(([field]) => field === data.imgfile)[3];
      readImage(event.target.files[0], maxSide, (dataUrl) => {
        keepImage(dataUrl, data.imgfile)
          .then((kept) => {
            doc[data.imgfile] = kept;
            changed(doc);
          })
          .catch((error) => MKH.app.status(error.message));
      });
    } else if (event.type === 'change' && data.imgurl) {
      const url = event.target.value.trim();
      if (/^https:\/\//.test(url)) {
        doc[data.imgurl] = url;
      } else if (!url) {
        delete doc[data.imgurl];
      }
      changed(doc);
    } else {
      return false;
    }
    return true;
  }

  /* 지우기는 두 번 눌러야 한다(12-15: 확인 없이 바로 지워졌다) — 처음 누르면 단추가 「정말 지우기」로 바뀌고(view.armed), 다른 곳을 누르면 풀린다.
     12-22: 시나리오 제작 · 조사자 시트가 같이 쓰도록 여기에 한 벌. */
  function dropButton(view, key, attribute, label) {
    const armed = view.armed === key;
    return `<button class="${armed ? 'danger' : 'ghost'} mini" ${attribute} data-arm="${escape(key)}">${armed ? '정말 지우기' : label}</button>`;
  }

  /* 눌림마다 한 번 부른다. 'armed' = 지우기 단추의 첫 눌림(다시 그리고 끝낸다) · 'cleared' = 걸려 있던 것이 풀림 · '' = 그대로. */
  function armStep(view, data) {
    const confirmed = Boolean(data.arm) && view.armed === data.arm;
    const wasArmed = Boolean(view.armed);
    view.armed = data.arm && !confirmed ? data.arm : '';
    if (view.armed) {
      return 'armed';
    }
    return wasArmed ? 'cleared' : '';
  }

  /* 얼굴 그림이 없을 때 동그라미에 넣는 첫 글자 — 따옴표로 시작하는 이름(“스키즈” 오'툴)은 따옴표를 건너뛴다. */
  const initialOf = (name) =>
    String(name || '')
      .replace(/^[^\p{L}\p{N}]+/u, '')
      .slice(0, 1);

  return {
    initialOf,
    dropButton,
    armStep,
    chips,
    factionChips,
    factionIcon,
    factionLabel,
    SLOTS,
    NO_SLOT,
    slotsOf,
    slotIcon,
    slotHome,
    bySlot,
    stepper,
    debounce,
    matchesQuery,
    readImage,
    keepImage,
    imageSlotsHtml,
    handleImageEvent,
  };
})();
