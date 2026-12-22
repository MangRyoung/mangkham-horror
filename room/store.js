/* 웹툴(oremas) 방 안에서 쓰는 보관소. 읽기만 한다 — 시트 · 커스텀 · 진행은 그 방에 이어 둔 세션 노트 캠페인의 문서에서 받는다.
   12-09 망령 「DB 는 거기 두되, 세션 노트 가서 방별로 편하게 제작」 · 「탁자는 웹툴」: 만들고 고치는 곳은 세션 노트, 여기는 불러와서 플레이만.
     시트            ← 자리 문서 pc/<자리> 의 mkh
     커스텀 조사자 · 카드 ← 자리 문서의 mkhc 와 방 문서 mkhi · mkhc
     캠페인 진행(혼돈 주머니) ← mkhr   시나리오 메모 · 오리지널 시나리오 ← mkhs(GM 만 보는 것은 GM 에게만 온다)
   고치는 것은 둘뿐: 팀 번역, 그리고 캠페인 진행 문서(putRun — 「시나리오 끝내기」의 기록 · 캠페인 기록지에서 고친 것 · 펴기 창의 「새 진행 만들기」).
   열 때 한 번, 그리고 「다시 받기」를 누를 때만 받는다(실시간 · 폴링 없음). 탁자 자체는 웹툴 방 상태에 있다(room/host.js). */
MKH.store = (function () {
  const NOTE_KINDS = ['pc', 'mkhi', 'mkhc', 'mkhr', 'mkhs', 'mkhp'];
  /* 방 문서로 하나씩 따로 있는 묶음 ← 세션 노트 kind */
  /* 12-17 파티(mkhp)는 하우스 금기 문서(js/taboo.js)를 읽으려고 받는다. */
  const ROOM_KINDS = { investigators: 'mkhi', cards: 'mkhc', campaigns: 'mkhr', scenarios: 'mkhs', parties: 'mkhp' };
  const loaded = { camp: null, docs: [] };

  /* 세션 노트 비밀구가 없으면 웹툴 계정으로(노트도 같은 계정 · 캠페인 권한을 쓴다). */
  function noteSecret(campId) {
    try {
      const own = localStorage.getItem('nt_sec_' + campId);
      const account = JSON.parse(localStorage.getItem('om_acct') || sessionStorage.getItem('om_acct') || 'null');
      return own || (account && account.token ? 'u:' + account.token : '');
    } catch (error) {
      return '';
    }
  }

  async function load() {
    loaded.camp = await window.OM_NOTES.linked(true);
    loaded.docs = loaded.camp ? await window.OM_STORE.ntDocs(loaded.camp.id, noteSecret(loaded.camp.id), NOTE_KINDS) : [];
    /* 12-17 받을 때마다 그 캠페인의 하우스 금기 · 「모두에게 공식 금기」를 탁자에 얹는다(js/taboo.js). */
    MKH.taboo.apply();
  }

  function seatDocs() {
    return loaded.docs.filter((row) => row.kind === 'pc' && row.data);
  }

  function sheets() {
    return seatDocs()
      .filter((row) => row.data.mkh && row.data.mkh.investigator)
      .map((row) => Object.assign({ name: row.data.name || '' }, row.data.mkh, { id: row.id, owner: row.data.player || '' }));
  }

  function list(bucket) {
    if (bucket === 'translations') {
      return MKH.teamtr.list();
    }
    if (bucket === 'sheets') {
      return sheets();
    }
    const own = loaded.docs.filter((row) => row.kind === ROOM_KINDS[bucket]).map((row) => row.data);
    const inSeats = seatDocs().flatMap((row) => Object.values((row.data.mkhc && row.data.mkhc[bucket]) || {}));
    return own.concat(inSeats);
  }

  function get(bucket, id) {
    if (bucket === 'translations') {
      return MKH.teamtr.get(id);
    }
    return list(bucket).find((doc) => (doc.id || doc.code) === id) || null;
  }

  function customCard(code) {
    return get('investigators', code) || get('cards', code);
  }

  function campName() {
    return loaded.camp ? loaded.camp.name : '';
  }

  /* 카드 크게 보기의 「번역 넣기」가 부른다. 그 밖의 묶음은 여기서 고치지 않는다. */
  function put(bucket, doc) {
    if (bucket === 'translations') {
      MKH.teamtr.put(doc);
    }
  }

  /* 캠페인 진행 문서를 세션 노트에 올린다(공개 범위는 있던 그대로). 자리에 앉은 PL 도 쓸 수 있는 문서다(세션 노트 patch_2026-12-09_아컴호러.sql). */
  async function putRun(run) {
    const row = loaded.docs.find((item) => item.kind === ROOM_KINDS.campaigns && item.id === run.id);
    await window.OM_STORE.ntPut(loaded.camp.id, noteSecret(loaded.camp.id), ROOM_KINDS.campaigns, run.id, run, (row && row.vis) || 'pub');
    if (row) {
      row.data = run;
    } else {
      loaded.docs.push({ kind: ROOM_KINDS.campaigns, id: run.id, data: run, vis: 'pub' });
    }
  }

  /* 이어 둔 세션 노트 캠페인의 id(웹툴 시트 탭의 「세션 노트 조사자 시트」 링크). 없으면 ''. */
  function campId() {
    return loaded.camp ? loaded.camp.id : '';
  }

  function newId(prefix) {
    return prefix + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
  }

  return { load, list, get, put, putRun, newId, customCard, campName, campId };
})();
