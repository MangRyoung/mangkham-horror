/* 웹툴(oremas) 방 안에서 쓰는 보관소. 읽기만 한다 — 시트 · 커스텀 · 진행은 그 방에 이어 둔 세션 노트 캠페인의 문서에서 받는다.
   12-09 망령 「DB 는 거기 두되, 세션 노트 가서 방별로 편하게 제작」 · 「탁자는 웹툴」: 만들고 고치는 곳은 세션 노트, 여기는 불러와서 플레이만.
     시트            ← 자리 문서 pc/<자리> 의 mkh
     커스텀 조사자 · 카드 ← 자리 문서의 mkhc 와 방 문서 mkhi · mkhc
     캠페인 진행(혼돈 주머니) ← mkhr
   열 때 한 번, 그리고 「다시 받기」를 누를 때만 받는다(실시간 · 폴링 없음). 탁자 자체는 웹툴 방 상태에 있다(room/host.js). */
MKH.store = (function () {
  const NOTE_KINDS = ['pc', 'mkhi', 'mkhc', 'mkhr'];
  /* 방 문서로 하나씩 따로 있는 묶음 ← 세션 노트 kind */
  const ROOM_KINDS = { investigators: 'mkhi', cards: 'mkhc', campaigns: 'mkhr' };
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

  /* 탁자에서 고칠 수 있는 것은 팀 번역뿐(카드 크게 보기의 「번역 넣기」). */
  function put(bucket, doc) {
    if (bucket === 'translations') {
      MKH.teamtr.put(doc);
    }
  }

  return { load, list, get, put, customCard, campName };
})();
