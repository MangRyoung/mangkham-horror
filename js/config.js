/* 망캄호러 설정. 포켓몬 · 4판 도구와 브라우저 저장 공간을 나누려고 열쇠 앞에 mkh. 를 붙인다. */
window.MKH = window.MKH || {};
window.MKH.config = {
  /* 이 저장소가 놓인 주소. 세션 노트 · 웹툴이 조각을 불러 쓸 때도 자료(data/)와 스타일을 여기서 받는다. */
  base: new URL('..', document.currentScript.src).href,
  /* 이 파일을 부른 주소에 붙은 판 번호(?v=). 자료 파일도 같은 번호를 붙여 받는다. */
  version: new URL(document.currentScript.src).searchParams.get('v') || '',
  /* 12-09 자료 파일(data/*.json)을 판 번호 없이 받아서, 새 판을 올려도 구문 DB 가 10분쯤 묵은 것으로 읽혔다. */
  dataUrl(name) {
    return this.base + 'data/' + name + '.json' + (this.version ? '?v=' + this.version : '');
  },
  storageKey: 'mkh.docs.v1',
  /* 12-09 망령 「추천대로」: 기본은 한국어 글 카드, 영어 그림은 눌렀을 때만 ArkhamDB 에서 불러온다. */
  imageBase: 'https://arkhamdb.com/bundles/cards/',
  /* 덱 가져오기가 부르는 공개 API. */
  deckApi: { arkhamdb: 'https://arkhamdb.com/api/public', arkhamBuild: 'https://api.arkham.build/v1/public/share' },
  /* 팀 공유 DB(공개해도 되는 키 — 권한은 DB 정책이 정한다). 묶음마다 kind 하나. */
  share: {
    url: 'https://jsnvqcvwspxzfnhdethl.supabase.co',
    key: 'sb_publishable_HDcgWnb1QS1P6GOiBPqdAA_yBJNhU7R',
    table: 'docs',
    kinds: {
      sheets: 'mkh_sheet',
      investigators: 'mkh_inv',
      cards: 'mkh_card',
      scenarios: 'mkh_scen',
      campaigns: 'mkh_run',
      parties: 'mkh_party',
      translations: 'mkh_tr',
    },
    configKind: 'mkh_cfg',
    signKind: 'mkh_sig',
  },
  listPage: 80,
};
