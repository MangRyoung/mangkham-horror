/* 팀 공유 DB. 망켓몬 · 4판 도구와 같은 Supabase 프로젝트의 docs 표(kind, id, data)를 쓰되 kind 를 mkh_ 로 따로 둔다.
   [[supabase-cost]]: 실시간 구독 · 주기 폴링은 하지 않는다. 열 때 한 번 받고, 고칠 때만 올린다. */
MKH.share = (function () {
  const settings = () => MKH.config.share;
  let client = null;

  function connect() {
    if (!client && window.supabase && settings().url) {
      client = window.supabase.createClient(settings().url, settings().key);
    }
    if (!client) {
      throw new Error('공유 DB 에 연결하지 못했어요.');
    }
    return client;
  }

  function unwrap(result) {
    if (result.error) {
      throw new Error(result.error.message);
    }
    return result.data || [];
  }

  /* ownerHash 를 주면 그 서명의 문서만 받는다. */
  async function list(kind, ownerHash) {
    let query = connect().from(settings().table).select('id,data').eq('kind', kind);
    if (ownerHash) {
      query = query.eq('data->>ownerHash', ownerHash);
    }
    return unwrap(await query.limit(2000));
  }

  async function put(kind, id, data) {
    unwrap(await connect().from(settings().table).upsert({ kind, id, data }, { onConflict: 'kind,id' }));
  }

  async function remove(kind, id) {
    unwrap(await connect().from(settings().table).delete().eq('kind', kind).eq('id', id));
  }

  return { list, put, remove, ready: () => Boolean(window.supabase && settings().url) };
})();
