/* 팀 공유 DB. 망켓몬 · 4판 도구와 같은 Supabase 프로젝트의 docs 표(kind, id, data)를 쓰되 kind 를 mkh_ 로 따로 둔다.
   [[supabase-cost]]: 실시간 구독 · 주기 폴링은 하지 않는다. 열 때 한 번 받고, 고칠 때만 올린다. */
MKH.share = (function () {
  const settings = () => MKH.config.share;
  let client = null;

  function connect() {
    if (!client && window.supabase && settings().url) {
      /* 12-29: 저장 요청에 로그인 표를 붙인다 — docs 는 로그인한 계정만 고칠 수 있다(웹툴 저장소의 js/dcauth.js). */
      client = window.supabase.createClient(settings().url, settings().key, { global: window.OM_DC ? { fetch: window.OM_DC.fetch } : {} });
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

  /* 12-14 망령 「supa 사용량도 체크나 개선하고」: 맞출 때마다 묶음 여섯의 문서를 통째로 받았다(내려받는 양이 요금) —
     먼저 번호와 고친 시각 · 가릴지 정할 칸만 받고(stamps), 이 브라우저 것보다 새것만 통째로 받는다(rows). */
  const STAMP = 'id,at:data->at,gmOnly:data->gmOnly,ownerHash:data->>ownerHash';
  const ROWS_AT_ONCE = 80;

  async function stamps(kind, ownerHash) {
    let query = connect().from(settings().table).select(STAMP).eq('kind', kind);
    if (ownerHash) {
      query = query.eq('data->>ownerHash', ownerHash);
    }
    return unwrap(await query.limit(2000));
  }

  async function rows(kind, ids) {
    const found = [];
    for (let at = 0; at < ids.length; at += ROWS_AT_ONCE) {
      const part = ids.slice(at, at + ROWS_AT_ONCE);
      found.push(...unwrap(await connect().from(settings().table).select('id,data').eq('kind', kind).in('id', part)));
    }
    return found;
  }

  async function put(kind, id, data) {
    unwrap(await connect().from(settings().table).upsert({ kind, id, data }, { onConflict: 'kind,id' }));
  }

  async function remove(kind, id) {
    unwrap(await connect().from(settings().table).delete().eq('kind', kind).eq('id', id));
  }

  return { list, stamps, rows, put, remove, ready: () => Boolean(window.supabase && settings().url) };
})();
