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
    ['portrait', '초상', '카드 머리 아래에 들어가는 얼굴 그림', 480],
    ['standing', '스탠딩', '배경을 지운 전신 그림 — 웹툴 RP 화면용', 1000],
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
    return '<div class="imgslots">' + slots.join('') + '</div>';
  }

  /* 줄인 그림을 문서에 넣을 글로 바꾼다. 세션 노트 안에서는 그쪽 저장소에 올린 주소(문서 크기 한도 때문), 제작기 사이트에서는 주소 글 그대로. */
  function keepImage(dataUrl, field) {
    return MKH.store.uploadImage ? MKH.store.uploadImage(dataUrl, field) : Promise.resolve(dataUrl);
  }

  /* 그림 칸의 눌림 · 입력 · 파일 고르기를 처리한다. 바뀌면 changed(doc) 를 부른다. 처리했으면 true. */
  function handleImageEvent(event, doc, changed) {
    const data = event.target.dataset;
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

  return { chips, factionChips, stepper, debounce, matchesQuery, readImage, imageSlotsHtml, handleImageEvent };
})();
