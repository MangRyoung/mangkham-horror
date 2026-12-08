/* 세션 노트 안에서 쓰는 보관소. js/store.js 와 같은 모양(list · get · put · remove · newId · customCard …)이라 조각들은 어디에 붙었는지 모른다.
   12-09 망령 「DB 는 거기 두되, 세션 노트 가서 방별로 편하게 제작」 · 「오리지널 시나리오는 세션 노트의 방 안쪽으로」:
   문서는 팀 DB(mkh_*)가 아니라 그 방(캠페인)의 세션 노트 문서로 들어간다.
     시트            → 자리 문서 pc/<자리>.mkh (PL 은 자기 자리만 고친다 — 서버 규칙 nt_put)
     커스텀 조사자 · 카드 → PL 것은 pc/<자리>.mkhc, GM 것은 mkhi/<id> · mkhc/<id>
     시나리오(준비 메모 · 오리지널) → mkhs/<id>   캠페인 진행 → mkhr/<id>
   12-09 망령 「이건 다 같이 하는 거니까 GM 이란 개념이 잘 없지」: 시나리오 · 진행은 자리에 앉은 모두가 보고 고친다(서버 규칙은 세션 노트 patch_2026-12-09_아컴호러.sql).
   숨기는 것은 하나뿐 — GM 이 만든 오리지널 시나리오와 그 카드(SECRET).
     팀 번역          → 방과 상관없는 팀 것이라 그대로 팀 DB(mkh_tr)
   고친 것은 잠깐 모았다가(SAVE_WAIT) 문서 하나에 한 번씩 올린다. */
MKH.store = (function () {
  const notes = () => window.NT;
  const SAVE_WAIT = 1500;
  /* 방 문서로 하나씩 따로 두는 묶음 → 세션 노트 kind */
  const ROOM_KINDS = { investigators: 'mkhi', cards: 'mkhc', scenarios: 'mkhs', campaigns: 'mkhr' };
  /* 자리에 앉은 PL 도 방 문서로 만들고 고치는 묶음 */
  const SHARED_BUCKETS = ['scenarios', 'campaigns'];
  /* PL 이 자기 자리 문서 안에 두는 묶음 */
  const SEAT_BUCKETS = ['investigators', 'cards'];
  const pending = new Map();
  const translations = new Map();
  let timer = 0;

  const seat = () => (notes().gm() ? 'gm' : notes().me());
  const keyOf = (bucket, id) => bucket + '/' + id;
  const idOf = (doc) => doc.id || doc.code;

  function blankSheet(pc) {
    return { id: pc.id, name: pc.name || '', investigator: '', deck: {}, xp: 0, physical: 0, mental: 0, notes: '' };
  }

  function sheetOf(pc) {
    return Object.assign(blankSheet(pc), pc.mkh, { id: pc.id });
  }

  /* 자리 문서 안에 든 PL 의 커스텀 문서들. */
  function seatDocs(bucket) {
    return notes()
      .list('pc')
      .flatMap((pc) => Object.values((pc.mkhc && pc.mkhc[bucket]) || {}));
  }

  function savedList(bucket) {
    if (bucket === 'translations') {
      return Array.from(translations.values());
    }
    if (bucket === 'sheets') {
      return notes()
        .list('pc')
        .filter((pc) => notes().canEdit('pc', pc.id))
        .map(sheetOf);
    }
    const kind = ROOM_KINDS[bucket];
    const own = notes()
      .list(kind)
      .map((row) => notes().data(kind, row.id));
    return SEAT_BUCKETS.includes(bucket) ? own.concat(seatDocs(bucket)) : own;
  }

  /* 아직 올리지 않은 고침을 덮어서 돌려준다(지운 것은 빼고, 새로 만든 것은 더한다). */
  function list(bucket) {
    const merged = new Map(savedList(bucket).map((doc) => [idOf(doc), doc]));
    pending.forEach((job) => {
      if (job.bucket !== bucket) {
        return;
      }
      if (job.doc) {
        merged.set(job.id, job.doc);
      } else {
        merged.delete(job.id);
      }
    });
    return Array.from(merged.values());
  }

  function get(bucket, id) {
    const job = pending.get(keyOf(bucket, id));
    if (job) {
      return job.doc;
    }
    if (bucket === 'sheets') {
      const pc = notes().data('pc', id);
      return pc ? sheetOf(Object.assign({ id }, pc)) : null;
    }
    return savedList(bucket).find((doc) => idOf(doc) === id) || null;
  }

  function schedule(bucket, id, doc, owner) {
    pending.set(keyOf(bucket, id), { bucket, id, doc, owner });
    clearTimeout(timer);
    timer = setTimeout(flush, SAVE_WAIT);
  }

  function put(bucket, doc) {
    if (SEAT_BUCKETS.includes(bucket) && !doc.seat) {
      doc.seat = seat();
    }
    schedule(bucket, idOf(doc), doc, doc.seat);
  }

  function remove(bucket, id) {
    const doc = get(bucket, id);
    if (doc) {
      schedule(bucket, id, null, doc.seat);
    }
  }

  /* 자리 문서를 지금 값에서 다시 읽어 한 칸만 바꿔 올린다 — 모으는 사이에 다른 칸(로그 등)이 바뀌었어도 덮지 않게. */
  function patchSeat(seatId, change) {
    const pc = notes().clone(notes().data('pc', seatId));
    change(pc);
    return notes().put('pc', seatId, pc);
  }

  /* 자리가 아직 없는 시트(GM 의 「새 시트」)는 자리 문서를 새로 만든다. 닌자 시트가 자리를 만드는 것과 같은 꼴. */
  async function createSeat(sheet) {
    const order = notes().list('pc').length;
    const made = await notes().put(
      'pc',
      sheet.id,
      { name: sheet.name || '새 조사자', image: '', player: '', sub: '', order, log: [], mkh: sheet },
      'pub',
    );
    return made && notes().put('pcp', sheet.id, {}, 'pl:' + sheet.id);
  }

  function writeSheet(job) {
    if (!notes().data('pc', job.id)) {
      return job.doc ? createSeat(job.doc) : true;
    }
    return patchSeat(job.id, (pc) => {
      if (job.doc) {
        pc.mkh = job.doc;
        pc.name = job.doc.name || pc.name;
        pc.image = pc.image || job.doc.portrait || '';
      } else {
        delete pc.mkh;
      }
    });
  }

  function writeSeatDoc(job) {
    return patchSeat(job.owner, (pc) => {
      pc.mkhc = pc.mkhc || {};
      pc.mkhc[job.bucket] = pc.mkhc[job.bucket] || {};
      if (job.doc) {
        pc.mkhc[job.bucket][job.id] = job.doc;
      } else {
        delete pc.mkhc[job.bucket][job.id];
      }
    });
  }

  /* GM 이 만든 오리지널 시나리오와 그 카드만 GM 에게만 보인다. 공식 시나리오의 준비 메모 · PL 이 만든 것은 모두 본다. */
  function isSecret(doc) {
    return Boolean(doc.gmOnly && doc.custom && notes().gm());
  }

  function writeRoomDoc(job) {
    const kind = ROOM_KINDS[job.bucket];
    if (!job.doc) {
      return notes().del(kind, job.id);
    }
    const saved = notes().doc(kind, job.id);
    return notes().put(kind, job.id, job.doc, saved ? saved.vis : isSecret(job.doc) ? 'gm' : 'pub');
  }

  function write(job) {
    if (job.bucket === 'sheets') {
      return writeSheet(job);
    }
    const inSeat = SEAT_BUCKETS.includes(job.bucket) && job.owner && job.owner !== 'gm';
    return inSeat ? writeSeatDoc(job) : writeRoomDoc(job);
  }

  /* 모아 둔 고침을 차례로 올린다. 못 올린 것은 남겨 둔다(세션 노트가 까닭을 알림으로 띄운다). */
  async function flush() {
    clearTimeout(timer);
    const jobs = Array.from(pending.entries());
    for (const [key, job] of jobs) {
      const saved = await write(job);
      if (saved !== false && pending.get(key) === job) {
        pending.delete(key);
      }
    }
  }

  function putTranslation(doc) {
    translations.set(doc.id, doc);
    MKH.share.put(MKH.config.share.kinds.translations, doc.id, doc).catch((error) => MKH.app.status('번역을 저장하지 못했어요: ' + error.message));
  }

  /* 붙을 때 한 번: 팀 번역을 받아 둔다(실시간 · 폴링 없음). */
  async function load() {
    try {
      const rows = await MKH.share.list(MKH.config.share.kinds.translations);
      rows.forEach((row) => translations.set(row.id, row.data));
    } catch (error) {
      MKH.app.status('팀 번역을 받지 못했어요: ' + error.message);
    }
  }

  function newId(prefix) {
    return prefix + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
  }

  function customCard(code) {
    return get('investigators', code) || get('cards', code);
  }

  /* 자리(시트)만 GM 이 만든다. 그 밖의 것은 자리에 앉은 PL 도 만든다. */
  function canCreate(bucket) {
    return notes().gm() || (SEAT_BUCKETS.concat(SHARED_BUCKETS).includes(bucket) && Boolean(notes().me()));
  }

  function canEdit(doc) {
    return notes().gm() || (Boolean(doc.seat) && doc.seat === notes().me());
  }

  /* 파티 탭이 읽는 그 방의 모든 시트. 주인 칸에는 자리의 플레이어 이름을 넣는다. */
  function teamSheets() {
    const sheets = notes()
      .list('pc')
      .map((pc) => Object.assign(sheetOf(pc), { owner: pc.player || '' }));
    return Promise.resolve(sheets);
  }

  function dataUrlToBlob(dataUrl) {
    const [head, body] = dataUrl.split(',');
    const bytes = Uint8Array.from(atob(body), (char) => char.charCodeAt(0));
    return new Blob([bytes], { type: head.slice(5, head.indexOf(';')) });
  }

  /* 그림은 문서에 넣지 않고(문서 크기 한도) 세션 노트의 그림 저장소에 올려 주소만 둔다. */
  function uploadImage(dataUrl, field) {
    return notes().upload(dataUrlToBlob(dataUrl), field === 'portrait' ? 'face' : 'photo', 'mkh_' + field);
  }

  return {
    list,
    get,
    put: (bucket, doc) => (bucket === 'translations' ? putTranslation(doc) : put(bucket, doc)),
    remove,
    newId,
    customCard,
    canCreate,
    canEdit,
    teamSheets,
    uploadImage,
    load,
    flush,
  };
})();
