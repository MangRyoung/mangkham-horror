/* 여러 탭이 같이 쓰는 작은 화면 조각. */
MKH.ui = (function () {
  const { escape } = MKH.text;

  /* 고르는 딱지 줄. items: [[값, 글]], current: 지금 값. data-<name>="값" 으로 눌림을 알린다. */
  function chips(name, items, current) {
    return (
      '<div class="chips">' +
      items
        .map(
          ([value, label]) =>
            '<button class="pick' + (value === current ? ' on' : '') + '" data-' + name + '="' + escape(value) + '">' + escape(label) + '</button>',
        )
        .join('') +
      '</div>'
    );
  }

  function factionChips(name, current, withAll) {
    const items = ['guardian', 'seeker', 'rogue', 'mystic', 'survivor', 'neutral'].map((code) => [code, MKH.data.nameOf('factions', code)]);
    return chips(name, withAll ? [['', '전체']].concat(items) : items, current);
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

  return { chips, factionChips, stepper, debounce, matchesQuery, readImage, keepImage, imageSlotsHtml, handleImageEvent };
})();
