/* 이 브라우저에 보관하는 문서: 커스텀 조사자 · 커스텀 카드 · 조사자 시트 · 시나리오(GM 칸 · 오리지널) · 캠페인 진행 · 팀 번역.
   서명과 팀 공유는 아직 없다(다음 작업). 묶음 이름 → { id: 문서 } 꼴. */
MKH.store = (function () {
  const BUCKETS = ['investigators', 'cards', 'sheets', 'scenarios', 'campaigns', 'translations', 'tables'];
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

  function customCard(code) {
    return docs.investigators[code] || docs.cards[code] || null;
  }

  return { list, get, put, remove, putQuiet, removeQuiet, flush: write, newId, customCard };
})();
