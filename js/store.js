/* 이 브라우저에 보관하는 문서: 커스텀 조사자 · 커스텀 카드 · 조사자 시트 · 시나리오(GM 칸 · 오리지널) · 캠페인 진행 · 파티 · 팀 번역.
   서명과 팀 공유는 아직 없다(다음 작업). 묶음 이름 → { id: 문서 } 꼴. */
MKH.store = (function () {
  const BUCKETS = ['investigators', 'cards', 'sheets', 'scenarios', 'campaigns', 'parties', 'translations'];
  let docs = read();

  function read() {
    let saved = {};
    try {
      saved = JSON.parse(localStorage.getItem(MKH.config.storageKey)) || {};
    } catch (error) {
      saved = {};
    }
    BUCKETS.forEach((bucket) => {
      saved[bucket] = saved[bucket] || {};
    });
    return saved;
  }

  function write() {
    try {
      localStorage.setItem(MKH.config.storageKey, JSON.stringify(docs));
    } catch (error) {
      MKH.app.status('저장하지 못했어요. 브라우저 저장 공간을 확인해 주세요.');
    }
  }

  function list(bucket) {
    return Object.values(docs[bucket]);
  }

  function get(bucket, id) {
    return docs[bucket][id] || null;
  }

  /* 고친 문서를 넣는다. 서명했으면 팀 DB 에도 올라간다(sync). */
  function put(bucket, doc) {
    if (MKH.sync) {
      MKH.sync.touched(bucket, doc);
    }
    docs[bucket][doc.id || doc.code] = doc;
    write();
  }

  function remove(bucket, id) {
    if (MKH.sync) {
      MKH.sync.removed(bucket, docs[bucket][id]);
    }
    delete docs[bucket][id];
    write();
  }

  /* 팀 DB 에서 받은 것을 넣고 뺄 때: 다시 올리지 않고, 저장은 flush 로 한 번에 한다. */
  function putQuiet(bucket, doc) {
    docs[bucket][doc.id || doc.code] = doc;
  }

  function removeQuiet(bucket, id) {
    delete docs[bucket][id];
  }

  function newId(prefix) {
    return prefix + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
  }

  /* 여기서는 누구나 시트 · 커스텀 문서를 새로 만든다. (세션 노트 안에서는 자리를 GM 이 만든다 — notes/store.js) */
  function canCreate() {
    return true;
  }

  /* 팀 시트 탭이 읽는 모두의 시트. 남의 시트를 그리려면 그 사람의 커스텀 조사자 · 전용 카드가 있어야 하므로 같이 받아 둔다(GM 전용은 뺀다). */
  async function teamSheets() {
    const kinds = MKH.config.share.kinds;
    const [sheetRows, investigatorRows, cardRows] = await Promise.all([
      MKH.share.list(kinds.sheets),
      MKH.share.list(kinds.investigators),
      MKH.share.list(kinds.cards),
    ]);
    investigatorRows.forEach((row) => get('investigators', row.id) || putQuiet('investigators', row.data));
    cardRows.filter((row) => !row.data.gmOnly).forEach((row) => get('cards', row.id) || putQuiet('cards', row.data));
    write();
    return sheetRows.map((row) => row.data);
  }

  function customCard(code) {
    return docs.investigators[code] || docs.cards[code] || null;
  }

  return { list, get, put, remove, putQuiet, removeQuiet, flush: write, newId, customCard, canCreate, teamSheets };
})();
