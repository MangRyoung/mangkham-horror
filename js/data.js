/* 카드 데이터 읽기와 찾기. data/ 는 tools/build_data.py 가 ArkhamDB 원본에서 만든다. */
MKH.data = (function () {
  const state = { meta: null, player: [], encounter: null, sced: null, byCode: new Map(), tabooOn: false, houseTaboo: {}, traits: null };

  /* 12-09 망령 「탁자는 매번 접속할 때마다 자료를 불러오는 중이 뜨는데 꼭 그래야 돼?」: 자료 파일(7MB 남짓)은 판 번호가 같으면 바뀌지 않는다 —
     이 브라우저의 보관함(Cache Storage)에 판 번호가 붙은 주소로 넣어 두고, 있으면 서버에 묻지 않고 그것을 쓴다. 판이 바뀌면 옛 판 것은 지운다. */
  const DATA_CACHE = 'mkh-data';

  async function cachedResponse(url) {
    const cache = await caches.open(DATA_CACHE);
    const kept = await cache.match(url);
    if (kept) {
      return kept;
    }
    const response = await fetch(url);
    if (response.ok) {
      await cache.put(url, response.clone());
      dropOldData(cache);
    }
    return response;
  }

  /* 지금 판 번호가 아닌 자료는 보관함에서 지운다. */
  async function dropOldData(cache) {
    const mark = 'v=' + MKH.config.version;
    const requests = await cache.keys();
    requests.filter((request) => !request.url.includes(mark)).forEach((request) => cache.delete(request));
  }

  /* 자료 파일 하나(data/<name>.json). 보관함을 못 쓰는 곳(사생활 보호 창 등)에서는 그냥 받는다. */
  async function fetchJson(name) {
    const url = MKH.config.dataUrl(name);
    const useCache = Boolean(window.caches && MKH.config.version);
    const response = await (useCache ? cachedResponse(url).catch(() => fetch(url)) : fetch(url));
    if (!response.ok) {
      throw new Error(name + ' 을(를) 불러오지 못했어요.');
    }
    return response.json();
  }

  /* 12-23 흑요석 협곡의 개활지: 조우 카드를 덮어 장소처럼 놓은 것 — 자료에는 없는 카드라 탁자에서만 쓴다(카드 DB 목록에는 안 나온다). */
  const OPEN_SKY = 'opensky';
  /* 12-23 검은 옥좌 앞에의 텅 빈 공간: 조사자 덱 맨 위 카드를 덮어 놓은 자리(장소가 아님 — 거리를 셀 때만 장소로). */
  const EMPTY_SPACE = 'emptyspace';
  const TABLE_CARDS = [
    {
      code: EMPTY_SPACE,
      name: '텅 빈 공간',
      type_code: 'location',
      faction_code: 'mythos',
      traits: '우주.',
      traits_en: 'EmptySpace.',
      text: '덮어 놓은 조사자 덱의 카드. 장소가 아니라서 조사자도 적도 들어갈 수 없습니다(카드가 허락할 때만). 거리를 셀 때는 장소로 칩니다. 이 자리에 장소가 놓이면 덮인 카드는 주인의 덱에 섞습니다.',
      quantity: 9,
      ko_text: true,
    },
    {
      code: OPEN_SKY,
      name: '개활지',
      type_code: 'location',
      faction_code: 'mythos',
      traits: '하늘.',
      traits_en: 'OpenSky.',
      text: '덮어 놓은 조우 카드. 거리와 이웃을 셀 때 장소로 칩니다. 조사자는 들어갈 수 없고, 조사하거나 단서를 놓을 수 없습니다. 판을 떠나면 정상 더미 맨 위로 갑니다.',
      quantity: 14,
      ko_text: true,
    },
  ];

  function index(cards) {
    cards.forEach((card) => state.byCode.set(card.code, card));
    backOwners = null;
  }

  /* SCED(TTS 모드)에서 뽑은 것: 카드 그림 자리 · 장소 연결 기호 · 시나리오 구성. tools/build_sced.py 가 만든다. */
  async function loadSced() {
    if (!state.sced) {
      state.sced = await fetchJson('sced');
    }
    return state.sced;
  }

  /* 12-09 21:39 「시험해봐」 탁자에서 찾음: 조우 세트 · 확장 이름도 영어뿐인 것이 있다(83 · 8개) — data/kometa.json(tools/name_manual.json 의 「@meta」)으로 덮는다. */
  function applyKoreanMeta(meta, kometa) {
    Object.entries(kometa).forEach(([table, names]) => {
      Object.entries(names).forEach(([code, name]) => {
        const row = meta[table] && meta[table][code];
        if (row && hasEnglish(row.name)) {
          row.name_en = row.name_en || row.name;
          row.name = name;
        }
      });
    });
  }

  async function loadBase() {
    const [meta, player, , kometa] = await Promise.all([fetchJson('meta'), fetchJson('player'), loadSced(), fetchJson('kometa').catch(() => ({}))]);
    applyKoreanMeta(meta, kometa);
    state.meta = meta;
    state.player = player;
    index(player);
  }

  /* 이름 칸의 표기([tdc_rune_n] · [day])를 읽히는 글로(js/text.js plainName). 읽어 들일 때 한 번만 바꾼다 — 화면마다 따로 바꾸지 않는다. */
  const NAME_KEYS = ['name', 'back_name'];

  function tidyNames(card) {
    NAME_KEYS.filter((key) => card[key]).forEach((key) => {
      card[key] = MKH.text.plainName(card[key]);
    });
  }

  /* 12-09 10:06 망령 「이미 한글 번역 되있는 이미지들 많잖아. 그거 효과에 넣어둬」: 공식 자료에는 조우 카드의 한국어 본문이 거의 없다.
     한국어판 카드 그림의 본문을 옮겨 적은 것(data/kotext.json — tools/text_manual.json 에 적고 tools/build_text.py 로 만든다)을 본문이 영어인 카드에 덮는다. */
  const KOTEXT_KEYS = ['text', 'back_text'];

  /* 12-09 「회합」 2인 시험: 공식 자료에 한국어 앞면만 있고 뒷면이 영어인 카드(주요사건 「무슨 일이야?!」의 뒷면 등)는
     ko_text 표시 때문에 통째로 건너뛰어 뒷면이 영어로 떴다 — 칸마다 그 칸이 영어일 때 덮는다. */
  function applyKoreanText(card, entry) {
    const keys = entry ? KOTEXT_KEYS.filter((key) => entry[key] && (!card.ko_text || hasEnglish(card[key]))) : [];
    if (!keys.length) {
      return;
    }
    keys.forEach((key) => {
      card[key + '_en'] = card[key + '_en'] || card[key];
      card[key] = entry[key];
    });
    card.ko_text = true;
  }

  /* 12-09 21:12 망령 「이름도 옮겨두면 되는게?」: 그림이 영어인 묶음은 이름 · 부제 · 뒷면 이름 · 특성도 영어뿐이다 — tools/name_manual.json 에 옮겨 적은 것을
     (kotext.json 에 같이 든다) 그 칸이 영어일 때만 덮는다. 영어는 <칸>_en 에 남긴다(name_en · traits_en 은 이미 있다). */
  const KONAME_KEYS = ['name', 'subname', 'back_name', 'traits'];
  const LATIN = /[A-Za-z]/;

  /* 칸에 영어 글자가 남아 있을 때만(「괴물. Ooze. 정예.」처럼 반만 옮겨진 특성도) 덮는다. 기호 표기([survivor])는 영어로 치지 않는다. */
  function hasEnglish(value) {
    return LATIN.test(String(value || '').replace(/\[[a-z_]+\]/g, ''));
  }

  function applyKoreanNames(card, entry) {
    KONAME_KEYS.filter((key) => entry && entry[key] && hasEnglish(card[key])).forEach((key) => {
      card[key + '_en'] = card[key + '_en'] || card[key];
      card[key] = entry[key];
    });
  }

  /* 조우 카드는 크기가 커서(4.8MB) 카드 DB 조우 칸 · 시나리오 DB 를 처음 열 때만 읽는다. */
  async function loadEncounter() {
    if (!state.encounter) {
      const [encounter, kotext] = await Promise.all([fetchJson('encounter'), fetchJson('kotext').catch(() => ({}))]);
      state.encounter = encounter;
      state.encounter.forEach((card) => applyKoreanText(card, kotext[card.code]));
      state.encounter.forEach((card) => applyKoreanNames(card, kotext[card.code]));
      state.englishText = state.encounter.filter((card) => card.ko_text === false).length;
      state.encounter.forEach(tidyNames);
      index(state.encounter.concat(TABLE_CARDS));
    }
    return state.encounter;
  }

  /* 카드 그림: 한국어 언어 팩이 있으면 그것, 없으면 영어판. back 은 뒷면(양면 카드의 다른 면).
     돌려주는 값은 스프라이트 시트의 주소와 칸: { url, columns, rows, index } 또는 null. */
  /* 12-15 망령 「실험체 이후 ~ 롤라 헤이즈 순서까지는 평행 조사자인데 그냥으로 처리했고」: 평행 조사자(900xx — 원래 조사자를 alternate_of 로 가리키고 다시 찍은 판은 아닌 카드)는
     TTS 그림 자료에 제 번호가 없고 「원래 번호-p」(앞뒤 모두 평행 면)로 들어 있다. 그 자리를 쓰고, 없으면 그림 없이 둔다 —
     이름 · 부제가 같다고 원래 조사자의 그림(능력치가 다른 카드)을 가져다 쓰지 않는다(아래 twinOf). */
  const PARALLEL_MARK = '-p';

  function isParallel(cardItem) {
    return Boolean(cardItem && cardItem.type_code === 'investigator' && cardItem.alternate_of && !cardItem.duplicate_of);
  }

  function spotOf(code) {
    const sced = state.sced;
    if (!sced) {
      return null;
    }
    const own = koSheetSpot(code) || sced.imgKo[KO_SPOT_SWAP[code] || code] || sced.img[code];
    const mine = state.byCode && state.byCode.get(code);
    if (own || !isParallel(mine)) {
      return own || null;
    }
    const parallelCode = mine.alternate_of + PARALLEL_MARK;
    return sced.imgKo[parallelCode] || sced.img[parallelCode] || null;
  }

  /* 12-09 14:10 망령 「정상화 해두고」: TTS 자료에서 그림 자리가 틀린 카드를 바로잡는 표.
     KO_SPOT_SWAP — 한국어 팩에서 두 카드의 그림이 서로 바뀐 것(후회스러운 탐사의 기억 ↔ 끔찍한 발견을 한 기억).
     FACE_FIX — ArkhamDB 의 면과 TTS 의 앞뒤가 엇갈린 것: 번호 → [TTS 번호, 앞면을 볼 때 TTS 뒷면을 쓰는지].
     납치당하다!(07252)는 이야기 면이 TTS 뒷면, 구금실(07252b)이 TTS 앞면에 있다.
     심연(10670)은 장소 면이 TTS 뒷면, 이야기 면(10670b)이 TTS 앞면에 있다(12-09 15시 조우 카드 본문 옮기다 찾음). */
  const KO_SPOT_SWAP = { '08579': '08581', '08581': '08579' };
  /* 12-28 망령 「로비 출입구 뒷면 카드가 한국어판이랑 영어랑 섞여있음」: 한국어 팩의 묶음 그림에는 있는데 번호가 빠져 영어판이 나오던 카드 —
     왼쪽 카드와 같은 한국어 묶음 그림에서, 영어판과 같은 칸을 쓴다(칸이 다르면 [번호, 칸]). 그림을 하나씩 보고 확인한 것만 적는다.
     공개 전 면이 같은 장소들은 판본도 하나로 맞춘다(03055 · 03252 는 한국어 그림이 있어도 판본이 달라 뒷면만 보고 어느 장소인지 알 수 있었다). */
  const KO_SHEET_MATES = {
    '03050': ['03053', '03054', '03055'],
    '03243': ['03048'],
    '03122': ['03121'],
    '03253': ['03247', '03248', '03249', '03250', '03251', '03254', ['03252', 21]],
    '05098': ['05092', '05094', '05099'],
    '06186': ['06130', '06131', '06132', '06135', '06136', '06137', '06138', '06139', '06140', '06141'],
    '06313': ['06306', '06307', '06310', '06312', '06314', '06315', '06319', '06321', '06322', '06351', '06353'],
    '07088': ['07089', '07090', '07091', '07092', '07093'],
    '07203': ['07204a', '07205b', '07206a'],
    '07233': ['07238'],
    '09717': ['09718'],
    '09597': ['09592', '09593'],
    '09628': ['09626'],
    '09639': ['09638'],
    '09671': ['09664'],
    '09677': ['09678'],
    '09687': ['09685', '09686'],
    10516: ['10515'],
    54057: ['54035'],
    70048: ['70043', '70047', '70050'],
  };
  const koMates = new Map(
    Object.entries(KO_SHEET_MATES).flatMap(([mate, codes]) =>
      codes.map((entry) => (Array.isArray(entry) ? [entry[0], { mate, index: entry[1] }] : [entry, { mate }])),
    ),
  );

  function koSheetSpot(code) {
    const found = koMates.get(code);
    const sheet = found && state.sced.imgKo[found.mate];
    const own = found && state.sced.img[code];
    return sheet && own ? [sheet[0], found.index === undefined ? own[1] : found.index] : null;
  }
  /* 12-09 16시 조우 카드 본문을 다 옮기고 검토하며 더함: 꿈의 경계(83022a) 장소 면 = TTS 83022b 앞면 · 몽환의 땅으로(83022b) = 그 뒷면,
     저 정도면 잘 맞겠군…(88024) 은 소포 배달 면이 TTS 앞면, 헴록 골짜기 교차로 · 오래된 제분소(10690a/b · 10691a/b)는 TTS 에 번호 하나로 있다. */
  const FACE_FIX = {
    '07252': ['07252', true],
    '07252b': ['07252', false],
    10670: ['10670', true],
    '10670b': ['10670', false],
    '83022a': ['83022b', false],
    '83022b': ['83022b', true],
    88024: ['88024', true],
    '10690a': ['10690', false],
    '10690b': ['10690', true],
    '10691a': ['10691', false],
    '10691b': ['10691', true],
  };
  /* 한국어 팩에서 뒷면 그림만 틀린 것: 번호 → 뒷면을 가져올 한국어 번호(null 이면 영어판 뒷면).
     교차로 · 오래된 제분소 저녁 면이 서로 바뀌었고, 돌아온 대의를 위하여(54042) 뒷면에는 돌아온 합일과 환멸(54046) 뒷면이 들어 있다. */
  const KO_BACK_FIX = { 10690: '10691', 10691: '10690', 54042: null };

  function backSpotOf(code) {
    const sced = state.sced;
    if (sced && code in KO_BACK_FIX) {
      return KO_BACK_FIX[code] ? sced.imgKo[KO_BACK_FIX[code]] : sced.img[code];
    }
    return spotOf(code);
  }

  /* 12-09 09:07 망령 「이미지 없는 카드들은 뭐임」: 다시 찍은 판(개정 기본판 016xx 등)의 카드 166장은 TTS 그림 자료에 제 번호가 없다 —
     같은 카드의 원래 번호(duplicate_of), 없으면 이름 · 부제 · 경험치가 같은 다른 판 카드의 그림 자리를 쓴다(찾은 것은 적어 둔다). */
  const twins = new Map();

  function twinOf(code) {
    if (!twins.has(code)) {
      const mine = state.byCode.get(code);
      if (isParallel(mine)) {
        twins.set(code, '');
        return '';
      }
      const same = (other) => other.name === mine.name && other.subname === mine.subname && other.xp === mine.xp && spotOf(other.code);
      const found = mine ? (spotOf(mine.duplicate_of) ? mine.duplicate_of : ((state.player || []).find(same) || {}).code) : '';
      twins.set(code, found || '');
    }
    return twins.get(code);
  }

  function sideSpot(code, back) {
    return code ? (back ? backSpotOf(code) : spotOf(code)) : null;
  }

  /* 12-17 02:25 망령 「빈 65장 검토해보고」: 그림이 없던 65장은 모두 ArkhamDB 와 TTS 의 번호 끝 글자가 엇갈린 것 —
     ArkhamDB 「04117a」 ↔ TTS 「04117」, ArkhamDB 「09557」 ↔ TTS 「09557a」. 앞 글자 a 를 떼거나 붙인 번호를 한 번 더 찾는다. */
  function letterTwinOf(code) {
    const plain = /^(\d+)a$/.exec(code);
    if (plain) {
      return plain[1];
    }
    return /^\d+$/.test(code) ? code + 'a' : '';
  }

  /* 12-17 02:12 망령 「한밤의 가면 보스 이미지가 안 나와요」: 주요사건 · 목적 · 장소의 뒷면에 인쇄된 카드(가면 쓴 사냥꾼 01121b 등)는 TTS 자료에 제 번호가 없다 —
     그 면을 뒷면으로 가진 카드(back_link 로 가리키는 카드, 없으면 같은 번호의 앞 글자 판)의 뒷면 그림을 쓴다. */
  let backOwners = null;

  function backOwnerOf(code) {
    if (!backOwners) {
      backOwners = new Map();
      state.byCode.forEach((card) => card.back_link && backOwners.set(card.back_link, card.code));
    }
    const owner = backOwners.get(code);
    if (owner && (spotOf(owner) || spotOf(letterTwinOf(owner)))) {
      return owner;
    }
    const split = /^(\d+)([b-z])$/.exec(code);
    if (!split) {
      return '';
    }
    const before = split[1] + String.fromCharCode(split[2].charCodeAt(0) - 1);
    const sibling = [before, split[2] === 'b' ? split[1] : ''].find((other) => other && spotOf(other));
    return sibling || '';
  }

  /* 12-23 02:11 망령 「웨이틀리 농가 폐허 카드가 공개면 이미지가 없는 데」: 뒷면이 묶음 시트가 아니라 그림 한 장(uniqueBack 0)이면 말없이 빈칸으로 두었다.
     그 한 장을 카드 하나만 쓰면 그 카드의 뒷면이고(02250 · 10578 · 06015a · 03009), 양면 장소 여럿이 같이 쓰면 공개 전 면이다 —
     가라앉은 도시의 장소 49곳은 시트 쪽이 공개한 면이라 처음부터 공개한 그림이 보였다(두 면을 바꿔 읽는다). 그 밖의 여럿이 쓰는 한 장은 덱의 공용 뒷면이라 없는 것으로 본다. */
  let backUsers = null;

  function backUsersOf(url) {
    if (!backUsers) {
      backUsers = new Map();
      [state.sced.img, state.sced.imgKo].forEach((spots) =>
        Object.entries(spots).forEach(([code, [sheet]]) => {
          const [, backUrl] = state.sced.sheets[sheet];
          backUsers.set(backUrl, (backUsers.get(backUrl) || new Set()).add(code));
        }),
      );
    }
    return backUsers.get(url) || new Set();
  }

  function singleSide(code, [, backUrl, , , uniqueBack]) {
    if (uniqueBack) {
      return '';
    }
    if (backUsersOf(backUrl).size === 1) {
      return 'own';
    }
    const place = card(code) || {};
    return place.type_code === 'location' && place.double_sided ? 'shared' : '';
  }

  function imageOf(cardCode, wantBack) {
    const fix = FACE_FIX[cardCode];
    const code = fix ? fix[0] : cardCode;
    const back = fix ? Boolean(wantBack) !== fix[1] : wantBack;
    const sced = state.sced;
    const spot = sideSpot(code, back) || sideSpot(letterTwinOf(code), back) || spotOf(twinOf(code));
    if (!spot) {
      const owner = back ? '' : backOwnerOf(code);
      return owner ? imageOf(owner, true) : null;
    }
    const sheet = sced.sheets[spot[0]];
    const [faceUrl, backUrl, columns, rows, uniqueBack] = sheet;
    const single = singleSide(code, sheet);
    if (single && back === (single === 'own')) {
      return { url: backUrl, columns: 1, rows: 1, index: 0 };
    }
    if (back && !uniqueBack && !single) {
      return null;
    }
    return { url: back && uniqueBack ? backUrl : faceUrl, columns, rows, index: spot[1] };
  }

  /* 12-23 헴록 베일의 운명 점검: 두 면이 제 번호를 가진 장소(「10706a」 · 「10706b」 — 예순 곳 남짓)는 TTS 자료에 「10706」 하나로만 있어 길이 하나도 이어지지 않았다.
     a 면은 그 자료 그대로, b 면은 공개된 면(기호가 비었으면 다른 면)을 두 자리에. */
  function twinLinks(code) {
    const [, base, face] = /^(\d{5})([ab])$/.exec(code) || [];
    const sides = base && (state.sced.loc[base] || state.sced.loc[base + 'a'] || state.sced.loc[base + 'b']);
    if (!sides) {
      return null;
    }
    const own = sides[1][0] ? sides[1] : sides[0];
    return face === 'a' && state.sced.loc[base] ? sides : [own, own];
  }

  /* 공개 전 장소의 뒷면 이름이 따로 있으면(도로 · 기차칸 …) 그 이름만 보인다 — 어느 장소인지는 들어가 봐야 안다. */
  function placeHidden(place) {
    const info = card(place.code) || {};
    return !place.revealed && !openOnly(place.code) && Boolean(info.back_name) && info.back_name !== info.name;
  }

  function placeName(place) {
    const info = card(place.code) || { name: place.code };
    return placeHidden(place) ? info.back_name : info.name;
  }

  /* 12-28 망령 「공개되지 않은 장소의 이름을 아래에 써서 스포함」: 카드 그림에 붙는 이름은 그 면에 적힌 이름 — 장소의 앞면 그림(back 아님)은 공개 전 면이다. */
  function faceName(code, back) {
    const info = card(code) || { name: code };
    return info.type_code === 'location' && !back ? placeName({ code, revealed: false }) : info.name;
  }

  /* 12-23 잊힌 시대 · 카르코사 점검: 장소 면이 하나뿐인 카드(탐사로 찾는 장소 · 뒷면이 이야기인 장소 — 168장)는 TTS 자료에 한 면만 적혀 있어,
     공개되는 순간 길이 모두 사라졌다(사냥꾼 · 「이어진 곳」 · 판의 길). 그런 카드는 적힌 면을 두 면에 같이 쓴다. */
  const isBareSide = (side) => !side.icon && !side.connections.length;

  /* 장소의 연결 기호: [앞면(공개 전), 뒷면(공개 뒤)] 각각 { icon, connections[] }. 없으면 null. */
  /* 12-23 22:48 망령(팀 제보) 「장소가 단면이라 비공개면이 없거든요? … 자기 마음대로 비공개면으로 만들고 단서를 배치하지 않아요」:
     공개 전 면이 없는 장소 — 단면 장소(탐사 · 조우 덱에서 나오는 것), 뒷면이 이야기 · 다른 장소 · 적-장소 · 주요목적인 장소. 카드 자료의 double_sided 는 「공개 전 면이 따로 있다」는 뜻이다.
     이런 장소는 공개 면으로 판에 들어오고(room/state openFaceup), 그림도 늘 그 번호의 앞면이다(locmap.shownBack). */
  function openOnly(code) {
    const info = card(code) || {};
    return info.type_code === 'location' && Boolean(info.encounter_code) && !info.double_sided && !info.custom;
  }

  function locationLinks(code) {
    const raw = state.sced && (state.sced.loc[code] || twinLinks(code));
    if (raw) {
      const sides = raw.map(([icon, connections]) => ({ icon, connections: connections ? connections.split('|') : [] }));
      const first = isBareSide(sides[0]) ? sides[1] : sides[0];
      return openOnly(code) || isBareSide(sides[1]) ? [first, first] : sides;
    }
    /* 커스텀 장소(12-09 16:05 「전부다」): 카드에 적은 기호 · 연결을 두 면에 같이 쓴다. */
    const custom = MKH.store.customCard(code);
    const side = custom && custom.icon ? { icon: custom.icon, connections: custom.connections || [] } : null;
    return side ? [side, side] : null;
  }

  /* 12-23 같은 점검: 한 장소가 기호를 둘 이상 갖기도 한다(「Square|ArkhamWoods」 — 아컴 숲 · 전시실 · 사학회 · 마법의 숲 …). 통째로 견주면 어디와도 안 맞으니 하나씩 본다. */
  const placeSigns = (link) => (link && link.icon ? link.icon.split('|') : []);

  /* from 면의 연결 기호 가운데 to 면의 기호가 있는가 — 기호로 잇는 길은 모두 이것으로 묻는다. */
  const linkReaches = (from, to) => Boolean(from && to) && placeSigns(to).some((sign) => from.connections.includes(sign));

  /* 12-23 헴록 베일 점검: TTS 자료와 카드 자료의 번호가 끝 글자 a 로 엇갈린 카드(「10706」 ↔ 「10706a」 — 예순네 장)는 구문이 하나도 안 걸리고, 줄에 적힌 번호와도 안 맞았다.
     탁자가 쓰는 번호는 늘 카드 자료의 것으로 맞춘다(시나리오 구성은 여기서, 구문 줄은 js/auto trueLine 에서). 둘 다 있는 번호는 그대로. */
  const FRONT_CODE = /^\d{5}a?$/;

  function trueCode(code) {
    if (!FRONT_CODE.test(code) || state.byCode.has(code)) {
      return code;
    }
    const twin = letterTwinOf(code);
    return state.byCode.has(twin) ? twin : code;
  }

  function sceneOf(referenceCode) {
    const scene = state.sced && state.sced.scen[referenceCode];
    return scene ? JSON.parse(JSON.stringify(scene).replace(/"(\d{5}a?)"/g, (_, code) => '"' + trueCode(code) + '"')) : null;
  }

  /* TTS(SCED) 자료는 양면 카드를 번호 하나(10593)로 적고 ArkhamDB 는 면마다(10593a · 10593b) 적는다 — 번호가 없으면 앞면(a)을 찾는다. */
  const FRONT_SIDE = 'a';

  /* 12-10 망령 「다른 시나리오도 테스트」: 시나리오 163개를 펴 보니 SCED 가 쓰는 번호 중 ArkhamDB 에 없는 것이 있었다 —
     면 · 판을 가르는 꼬리(10512a · 88023b · 09557a · 05046-m)는 꼬리를 뗀 카드로, 둘째 장에 따로 번호를 붙인 카드는 표로 첫 장에 잇는다. */
  const SIDE_TAIL = /^(\d{5})(?:[ab]|-m)$/;
  const SCED_COPIES = { 11597: '11596' };

  function baseCode(code) {
    const found = String(code).match(SIDE_TAIL);
    return SCED_COPIES[code] || (found && found[1]) || '';
  }

  function card(code) {
    return (
      state.byCode.get(code) ||
      state.byCode.get(code + FRONT_SIDE) ||
      MKH.store.customCard(code) ||
      (baseCode(code) && state.byCode.get(baseCode(code))) ||
      null
    );
  }

  function nameOf(table, code) {
    const row = state.meta[table][code];
    return row ? row.name : code || '';
  }

  /* 금기: 공식 목록(meta.taboo)과 원본에 아직 없는 목록(meta.tabooExtra — 그리무아르 1.2)은 켜져 있을 때(state.tabooOn)만,
     하우스 금기(state.houseTaboo — 파티 탭의 팀 문서, js/taboo.js)는 늘 얹는다(12-17 01:44 망령 「개인별 추가 금기 설정」 → 「캠페인(팀) 단위」).
     겹치면 경험치 · 비용은 더하고, 글은 줄을 잇고, 장수 제한 · 금지 · 신속 · 아이콘은 뒤의 것(하우스)이 이긴다. 대상이 아니면 null. */
  function tabooOf(code) {
    const lists = state.tabooOn && state.meta ? [state.meta.taboo, state.meta.tabooExtra].filter(Boolean) : [];
    const parts = lists.map((list) => list.cards[code]).filter(Boolean);
    if (state.houseTaboo[code]) {
      parts.push(Object.assign({ house: true }, state.houseTaboo[code]));
    }
    return parts.length ? parts.reduce(mergeTaboo, {}) : null;
  }

  /* ── 플레이어 카드 키워드(12-17 02:00 망령 「응 넣어」 — 결속 · 연구됨 · 추방 · 위험) ── 영어 원문으로 본다(한국어는 문장 속이라 꼴이 고르지 않다). */
  const englishOf = (code) => {
    const found = card(code) || {};
    return String(found.text_en || found.text || '');
  };
  /* 12-24 전체 검토: 카드 글이 그 피해(공포)를 「직접」으로만 말하는 카드 — 구문 줄은 직접과 보통을 가르지 않고 「피해 +1」로 적혀 있어(100여 장)
     탁자가 글을 보고 가른다. 한 카드에 직접 · 보통이 섞여 있으면 모른다(거짓). */
  function onlyDirect(code, kind) {
    const word = kind === 'horror' ? 'horror' : 'damage';
    const text = englishOf(code);
    const all = (text.match(new RegExp('\\b' + word + '\\b', 'g')) || []).length;
    const direct = (text.match(new RegExp('(?<![Nn]on-)\\bdirect ' + word + '\\b', 'g')) || []).length;
    return direct > 0 && direct === all;
  }

  const KEYWORD_LINE = (word) => new RegExp('(^|\\n|\\. |>)' + word + '\\.');

  /* 낸 뒤 스스로를 추방하는 사건(조명탄 · 의지의 시험 · 끝내주는 운 · 운명인가 숙명인가 · 구명줄). */
  function exilesItself(code) {
    const found = card(code) || {};
    const name = found.name_en || '';
    return found.type_code === 'event' && Boolean(name) && englishOf(code).includes('Exile ' + name + '.');
  }

  const hasPeril = (code) => KEYWORD_LINE('Peril').test(englishOf(code));
  /* 12-19 20:06 망령 「무수한 키워드를 인식 못 해요 · 표적 3장 넣으면 경험치 3점임」: 무수한(Myriad) — 같은 이름은 3장까지, 경험치는 한 장 몫만.
     커스텀 카드는 한국어 글(「무수한.」)로도 본다. */
  const isMyriad = (code) => KEYWORD_LINE('Myriad').test(englishOf(code)) || KEYWORD_LINE('무수한').test(String((card(code) || {}).text || ''));
  /* 12-23 01:28 망령 「개선해 그럼」: 카드 글의 장수 한도(영어 원문) — 탁자 room/state 0754_limits 가 센다.
     kind: commit = 판정마다 올릴 수 있는 장수 · event = 낼 수 있는 장수 · all = 모두 합쳐 판에 · seat = 조사자마다 판에 · place = 장소마다 · host = 자산(적)마다. */
  const LIMIT_SPANS = { game: '게임', round: '라운드', turn: '차례', phase: '단계', attack: '공격' };
  const LIMIT_COUNTS = { one: 1, once: 1, twice: 2 };
  const LIMIT_TEXTS = [
    ['commit', /Max (?<count>\d+) committed per (?:skill )?test/i],
    [
      'event',
      /Max (?<count>\d+|one|once|twice)(?: \[\[(?<trait>[^\]]+)\]\])?(?: times?)? per (?<span>game|round|turn|phase|attack)(?<each> for each investigator)?/i,
    ],
    ['all', /(?:Group limit|Max) (?<count>\d+)(?: copies of [^.]*?)? in play/i],
    ['seat', /(?<!Group )Limit (?<count>\d+)(?: \[\[(?<trait>[^\]]+)\]\])? (?:per investigator|in play)/i],
    ['place', /(?<!Group )Limit (?<count>\d+)(?: \[\[(?<trait>[^\]]+)\]\])? (?:per location|attached(?! \w))/i],
    ['host', /(?<!Group )Limit (?<count>\d+) per (?:asset|enemy)/i],
  ];

  const limitsRead = new Map();

  function readLimits(code) {
    const text = englishOf(code).replace(/<[^>]+>/g, '');
    const isEvent = (card(code) || {}).type_code === 'event';
    return LIMIT_TEXTS.map(([kind, pattern]) => [kind, pattern.exec(text)])
      .filter(([kind, found]) => found && (kind !== 'event' || isEvent))
      .map(([kind, { groups }]) => ({
        kind,
        count: Number(groups.count) || LIMIT_COUNTS[groups.count.toLowerCase()],
        trait: groups.trait || '',
        span: LIMIT_SPANS[groups.span] || '',
        perSeat: Boolean(groups.each),
      }));
  }

  function cardLimits(code) {
    if (!limitsRead.has(code) && card(code)) {
      limitsRead.set(code, readLimits(code));
    }
    return limitsRead.get(code) || [];
  }

  const isResearched = (code) => KEYWORD_LINE('Researched').test(englishOf(code));

  /* 결속: 덱(과 조사자)의 카드 이름에 묶인 카드들 — 장수는 그 카드의 한 벌 장수(자료 quantity). */
  function bondedFor(codes) {
    const names = new Set(codes.map((code) => (card(code) || {}).name_en).filter(Boolean));
    return state.player.filter((item) => item.bonded_to && names.has(item.bonded_to)).flatMap((item) => Array(item.quantity || 1).fill(item.code));
  }

  function mergeTaboo(sum, part) {
    const merged = Object.assign({}, sum, part);
    ['xp', 'cost'].forEach((key) => {
      merged[key] = (sum[key] || 0) + (part[key] || 0) || undefined;
    });
    merged.text = [sum.text, part.text].filter(Boolean).join('\n') || undefined;
    merged.house = Boolean(sum.house || part.house);
    if (part.forbidden) {
      merged.deck_limit = 0;
    }
    return merged;
  }

  function cycleOf(cardItem) {
    const pack = state.meta.packs[cardItem.pack_code];
    return pack ? pack.cycle_code : '';
  }

  function cycles() {
    return Object.values(state.meta.cycles).sort((left, right) => left.position - right.position);
  }

  function investigators() {
    return state.player.filter((item) => item.type_code === 'investigator');
  }

  /* 플레이어 카드의 특성 목록: [{ en, ko, count }] 많이 쓰이는 차례. 덱 조건은 영어 특성으로 판정하므로(deckrules) 짝을 같이 둔다. */
  function traits() {
    if (!state.traits) {
      const found = new Map();
      deckPool().forEach((item) => {
        const korean = String(item.traits || '').split('.');
        String(item.traits_en || '')
          .split('.')
          .forEach((english, position) => {
            const en = english.trim();
            if (en) {
              const entry = found.get(en) || { en, ko: (korean[position] || en).trim(), count: 0 };
              entry.count += 1;
              found.set(en, entry);
            }
          });
      });
      state.traits = Array.from(found.values()).sort((left, right) => right.count - left.count);
    }
    return state.traits;
  }

  /* 영어 특성의 한국어 이름. 목록에 없으면 받은 글 그대로. */
  /* 12-17 00:31 「맞춤형 카드 향상기능 없데」: 맞춤형 카드(진홍 열쇠)의 향상 칸 — customization_options(칸마다 xp 개의 □)와 customization_text(칸마다 한 줄).
     filled = 칸마다 칠한 □ 수(시트의 custom[카드]). 다 칠한 칸이 열린 향상 — 비용 · 체력 · 정신력 바뀜을 더해 준다(시트 · 탁자가 같이 쓴다). */
  function customState(code, filled = []) {
    const found = card(code) || {};
    const lines = String(found.customization_text || '').split('\n');
    const options = (found.customization_options || []).map((option, index) => ({
      xp: option.xp || 0,
      line: lines[index] || '',
      choice: Boolean(option.choice),
      open: (filled[index] || 0) >= (option.xp || 0),
      filled: Math.min(filled[index] || 0, option.xp || 0),
      option,
    }));
    const sum = (key) => options.filter((item) => item.open).reduce((total, item) => total + (item.option[key] || 0), 0);
    return {
      options,
      spent: options.reduce((total, item) => total + item.filled, 0),
      cost: sum('cost'),
      health: sum('health'),
      sanity: sum('sanity'),
    };
  }

  function isCustomizable(code) {
    return Boolean(((card(code) || {}).customization_options || []).length);
  }

  /* 12-17 08:54 탑승물 창에 「Ocean」이 그대로 떴다 — 플레이어 카드에 없는 특성(바다 · 도로 …)은 조우 자료의 한국어 특성에서 찾는다(받은 뒤에만). */
  function encounterTraitName(english) {
    if (!state.encounterTraits && (state.encounter || []).length) {
      state.encounterTraits = new Map();
      state.encounter.forEach((item) => {
        const korean = String(item.traits || '').split('.');
        String(item.traits_en || '')
          .split('.')
          .forEach((word, position) => {
            const key = word.trim().toLowerCase();
            const ko = (korean[position] || '').trim();
            if (key && ko && !/[A-Za-z]/.test(ko) && !state.encounterTraits.has(key)) {
              state.encounterTraits.set(key, ko);
            }
          });
      });
    }
    return state.encounterTraits ? state.encounterTraits.get(String(english).toLowerCase()) : '';
  }

  /* 「A|B」처럼 여럿이면 하나씩 옮겨 「 · 」로 잇는다. */
  function traitName(english) {
    if (String(english).includes('|')) {
      return english.split('|').map(traitName).join(' · ');
    }
    const entry = traits().find((item) => item.en.toLowerCase() === String(english).toLowerCase());
    return entry ? entry.ko : encounterTraitName(english) || english;
  }

  /* 덱에 넣을 수 있는 카드: 조사자 · 숨은 뒷면 · 중복 재판을 뺀 플레이어 카드. */
  function deckPool() {
    return state.player.filter((item) => item.type_code !== 'investigator' && !item.hidden && !item.duplicate_of);
  }

  /* 12-17 02:03 팀원 제보 「시나리오에서 덱에 카드 넣어주는 게 구현이 안 된 듯? … 플레이어 카드 아니라고 검색에도 안 잡혀요 — 리타 챈들러」:
     시나리오가 덱에 넣으라고 주는 카드(이야기 자산 · 사건 · 기술 — 조우 자료에 든 것). 조우 자료를 받은 뒤에만(loadEncounter) 있다. */
  const STORY_TYPES = ['asset', 'event', 'skill'];

  function storyPool() {
    return (state.encounter || []).filter((item) => STORY_TYPES.includes(item.type_code) && !item.duplicate_of);
  }

  /* 결말 글의 「‘리타 챈들러’ 카드를 얻습니다」 같은 이름으로 그 카드 번호(이야기 카드 먼저, 없으면 플레이어 카드 — 이름이 같은 것은 레벨 0). 못 찾으면 ''. */
  function storyCardByName(name) {
    const clean = String(name || '').trim();
    const found = storyPool().find((item) => item.name === clean) || deckPool().find((item) => item.name === clean && !item.xp);
    return found ? found.code : '';
  }

  return {
    OPEN_SKY,
    EMPTY_SPACE,
    state,
    fetchJson,
    loadBase,
    loadEncounter,
    loadSced,
    imageOf,
    isParallel,
    locationLinks,
    openOnly,
    placeSigns,
    linkReaches,
    placeHidden,
    placeName,
    faceName,
    sceneOf,
    trueCode,
    card,
    nameOf,
    tabooOf,
    setHouseTaboo: (cards) => (state.houseTaboo = cards || {}),
    exilesItself,
    storyPool,
    storyCardByName,
    hasPeril,
    isMyriad,
    cardLimits,
    onlyDirect,
    isResearched,
    bondedFor,
    cycleOf,
    cycles,
    investigators,
    deckPool,
    traits,
    traitName,
    customState,
    isCustomizable,
  };
})();
