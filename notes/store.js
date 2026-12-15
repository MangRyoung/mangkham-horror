/* 세션 노트 안에서 쓰는 보관소. js/store.js 와 같은 모양(list · get · put · remove · newId · customCard …)이라 조각들은 어디에 붙었는지 모른다.
   12-09 망령 「DB 는 거기 두되, 세션 노트 가서 방별로 편하게 제작」 · 「오리지널 시나리오는 세션 노트의 방 안쪽으로」:
   문서는 팀 DB(mkh_*)가 아니라 그 방(캠페인)의 세션 노트 문서로 들어간다.
     시트            → 자리 문서 pc/<자리>.mkh (PL 은 자기 자리만 고친다 — 서버 규칙 nt_put)
     커스텀 조사자 · 카드 → PL 것은 pc/<자리>.mkhc, GM 것은 mkhi/<id> · mkhc/<id>
     시나리오(준비 메모 · 오리지널) → mkhs/<id>   캠페인 진행 → mkhr/<id>   파티 → mkhp/<id>
   12-09 망령 「이건 다 같이 하는 거니까 GM 이란 개념이 잘 없지」: 시나리오 · 진행은 자리에 앉은 모두가 보고 고친다(서버 규칙은 세션 노트 patch_2026-12-09_아컴호러.sql).
   숨기는 것은 하나뿐 — GM 이 만든 오리지널 시나리오와 그 카드(SECRET).
     팀 번역          → 방과 상관없는 팀 것이라 그대로 팀 DB(mkh_tr) — js/teamtr.js
   고친 것은 잠깐 모았다가(SAVE_WAIT) 문서 하나에 한 번씩 올린다. */
MKH.store = (function () {
  const notes = () => window.NT;
  const SAVE_WAIT = 1500;
  /* 방 문서로 하나씩 따로 두는 묶음 → 세션 노트 kind */
  const ROOM_KINDS = { investigators: 'mkhi', cards: 'mkhc', scenarios: 'mkhs', campaigns: 'mkhr', parties: 'mkhp' };
  /* 자리에 앉은 PL 도 방 문서로 만들고 고치는 묶음 */
  const SHARED_BUCKETS = ['scenarios', 'campaigns', 'parties'];
  /* PL 이 자기 자리 문서 안에 두는 묶음 */
  const SEAT_BUCKETS = ['investigators', 'cards'];
  const pending = new Map();
  let timer = 0;

  const seat = () => (notes().gm() ? 'gm' : notes().me());
  const keyOf = (bucket, id) => bucket + '/' + id;
  const idOf = (doc) => doc.id || doc.code;

  function blankSheet(pc) {
    return { id: pc.id, name: pc.name || '', investigator: '', deck: {}, xp: 0, physical: 0, mental: 0, notes: '' };
  }

  /* 12-09: 세션 노트가 쥐고 있는 문서를 그대로 내주면 화면 조각이 그 안쪽(덱 · 기록지 칸)을 바로 고쳐 버려, 올릴 때 「바뀐 것 없음」으로 보이고
     고친 것이 잠시 뒤 되돌아갔다(덱에 카드를 넣어도 1.5초 뒤 사라짐). 내줄 때는 늘 사본을 준다. */
  const copyOf = (doc) => notes().clone(doc);

  function sheetOf(pc) {
    return Object.assign(blankSheet(pc), copyOf(pc.mkh || {}), { id: pc.id });
  }

  /* 자리 문서 안에 든 PL 의 커스텀 문서들. */
  function seatDocs(bucket) {
    return notes()
      .list('pc')
      .flatMap((pc) => Object.values((pc.mkhc && pc.mkhc[bucket]) || {}))
      .map(copyOf);
  }

  function savedList(bucket) {
    if (bucket === 'translations') {
      return MKH.teamtr.list();
    }
    if (bucket === 'sheets') {
      const mine = mySeatIds();
      return notes()
        .list('pc')
        .filter((pc) => notes().canEdit('pc', pc.id) || mine.includes(pc.id))
        .map(sheetOf);
    }
    const kind = ROOM_KINDS[bucket];
    const own = notes()
      .list(kind)
      .map((row) => copyOf(notes().data(kind, row.id)));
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

  /* 12-15 16:43 망령 「조사자 시트에는 조이 기본덱 밖에 없는데」 · 「시트 날아간 위니는 왜 파티에 남아있을까」: 계정 PL 은 자리가 여럿이어도 지금 앉은 자리의 시트만 보였다
     (세션 노트의 권한은 지금 자리 하나로 정해진다). 시트 목록에는 내 자리 전부를 보이고, 다른 자리의 시트를 고르면 그 자리로 바꿔 앉는다(useSheet — 바꾼 뒤에 고친다). */
  function mySeatIds() {
    const role = !notes().gm() && account() && account().roleOf ? account().roleOf(notes().ST.camp) : null;
    return role ? (role.seats || []).concat(role.seat || []).filter(Boolean) : [];
  }

  /* 고른 시트가 내 다른 자리면 그 자리로 바꿔 앉고 true(세션 노트가 화면을 다시 연다). 지금 자리 · GM · 바꿀 수 없을 때는 false. */
  function useSheet(id) {
    if (notes().gm() || id === notes().me() || !mySeatIds().includes(id) || !account().useSeat) {
      return false;
    }
    account().useSeat(id);
    return true;
  }

  /* 12-15 망령 「(자리 새로 파는 기능) PL도 보이게 해줘」: 계정으로 들어온 PL 은 세션 노트의 자리 만들기(NT_ACCT.newSeat — 서버가 시트를 만들고 바로 앉힌다)로 만든다. */
  const account = () => window.NT_ACCT;
  const playerMakesSeat = () => !notes().gm() && Boolean(account() && account().canNewSeat && account().canNewSeat());

  /* 자리가 아직 없는 시트(「새 시트」)는 자리 문서를 새로 만든다. 닌자 시트가 자리를 만드는 것과 같은 꼴. */
  async function createSeat(sheet) {
    const order = notes().list('pc').length;
    const seatDoc = { name: sheet.name || '새 조사자', image: sheet.portrait || '', player: '', sub: '', order, log: [], mkh: sheet };
    if (playerMakesSeat()) {
      /* 못 만들었으면(서버 패치 전 등) 세션 노트가 까닭을 알린다 — 다시 올리려 들지 않게 줄에서 내리고 화면을 되돌린다. */
      const made = await account().newSeat(sheet.id, seatDoc);
      if (!made) {
        notes().render();
      }
      return true;
    }
    const made = await notes().put('pc', sheet.id, seatDoc, 'pub');
    return made && notes().put('pcp', sheet.id, {}, 'pl:' + sheet.id);
  }

  /* 12-15 망령 「조사자를 바꾸니까 덱이 사라지는 게 아니라 그 상태로 증식 … 파티에 없는 조사자가 잔뜩」: 「시트 지우기」가 시트 칸만 비우고 자리는 남겨서,
     지운 시트가 빈 시트로 되살아나고 「새 시트」를 누를 때마다 자리가 쌓였다. 아컴호러 방에서는 자리 = 조사자 시트이므로 자리 문서(pc · pcp)째 지운다
     (세션 노트의 「실행 취소」 알림 · 휴지통으로 되살릴 수 있다). PL 이 제 자리를 지웠으면 그 자리에서 일어난다. */
  async function removeSeat(seatId) {
    const gone = await notes().del('pc', seatId);
    if (gone === false) {
      return false;
    }
    await notes().del('pcp', seatId);
    if (notes().toastUndo) {
      notes().toastUndo('시트(자리)를 지웠어요');
    }
    if (!notes().gm() && account() && account().leftSeat) {
      await account().leftSeat();
    }
    return true;
  }

  function writeSheet(job) {
    if (!notes().data('pc', job.id)) {
      return job.doc ? createSeat(job.doc) : true;
    }
    if (!job.doc) {
      return removeSeat(job.id);
    }
    return patchSeat(job.id, (pc) => {
      pc.mkh = job.doc;
      pc.name = job.doc.name || pc.name;
      /* 12-09: 초상을 바꿔도 자리 그림이 옛 그림으로 남았다 — 시트에 초상이 있으면 자리 그림도 그것으로 맞춘다. */
      pc.image = job.doc.portrait || pc.image || '';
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

  function newId(prefix) {
    return prefix + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
  }

  function customCard(code) {
    return get('investigators', code) || get('cards', code);
  }

  /* 자리(시트)는 GM 과, 계정으로 들어온 PL(제 자리를 스스로 — 12-15)이 만든다. 그 밖의 것은 자리에 앉은 PL 도 만든다. */
  function canCreate(bucket) {
    if (bucket === 'sheets') {
      return notes().gm() || playerMakesSeat();
    }
    return notes().gm() || (SEAT_BUCKETS.concat(SHARED_BUCKETS).includes(bucket) && Boolean(notes().me()));
  }

  function canEdit(doc) {
    return notes().gm() || (Boolean(doc.seat) && doc.seat === notes().me());
  }

  /* 진행의 파티 칸이 읽는 그 방의 모든 시트(고칠 수 없는 남의 시트도 — 이름과 조사자만 쓴다). */
  function partySheets() {
    return notes().list('pc').map(sheetOf);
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
    put: (bucket, doc) => (bucket === 'translations' ? MKH.teamtr.put(doc) : put(bucket, doc)),
    remove,
    newId,
    customCard,
    canCreate,
    canEdit,
    useSheet,
    teamSheets,
    partySheets,
    uploadImage,
    load: () => MKH.teamtr.load(),
    flush,
  };
})();
