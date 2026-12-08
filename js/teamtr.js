/* 팀 번역(조우 카드 본문). 방 · 캠페인과 상관없는 팀 것이라 어디에 붙어 있든 팀 DB(mkh_tr)에서 받고 올린다.
   세션 노트 안(notes/store.js)과 웹툴 방(room/store.js)의 보관소가 같이 쓴다. 붙을 때 한 번만 받는다(실시간 · 폴링 없음). */
MKH.teamtr = (function () {
  const docs = new Map();
  const kind = () => MKH.config.share.kinds.translations;

  function list() {
    return Array.from(docs.values());
  }

  function get(id) {
    return docs.get(id) || null;
  }

  function put(doc) {
    docs.set(doc.id, doc);
    MKH.share.put(kind(), doc.id, doc).catch((error) => MKH.app.status('번역을 저장하지 못했어요: ' + error.message));
  }

  async function load() {
    try {
      const rows = await MKH.share.list(kind());
      rows.forEach((row) => docs.set(row.id, row.data));
    } catch (error) {
      MKH.app.status('팀 번역을 받지 못했어요: ' + error.message);
    }
  }

  return { list, get, put, load };
})();
