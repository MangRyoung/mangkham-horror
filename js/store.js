/* 이 브라우저에 보관하는 문서: 커스텀 조사자 · 커스텀 카드 · 조사자 시트 · 시나리오(GM 칸 · 오리지널) · 캠페인 진행 · 팀 번역.
   서명과 팀 공유는 아직 없다(다음 작업). 묶음 이름 → { id: 문서 } 꼴. */
MKH.store = (function () {
  const BUCKETS = ['investigators', 'cards', 'sheets', 'scenarios', 'campaigns', 'translations'];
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

  function put(bucket, doc) {
    docs[bucket][doc.id || doc.code] = doc;
    write();
  }

  function remove(bucket, id) {
    delete docs[bucket][id];
    write();
  }

  function newId(prefix) {
    return prefix + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
  }

  function customCard(code) {
    return docs.investigators[code] || docs.cards[code] || null;
  }

  return { list, get, put, remove, newId, customCard };
})();
