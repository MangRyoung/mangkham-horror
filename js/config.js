/* 망캄호러 설정. 포켓몬 · 4판 도구와 브라우저 저장 공간을 나누려고 열쇠 앞에 mkh. 를 붙인다. */
window.MKH = window.MKH || {};
window.MKH.config = {
  storageKey: 'mkh.docs.v1',
  /* 12-09 망령 「추천대로」: 기본은 한국어 글 카드, 영어 그림은 눌렀을 때만 ArkhamDB 에서 불러온다. */
  imageBase: 'https://arkhamdb.com/bundles/cards/',
  /* 덱 가져오기가 부르는 공개 API. */
  deckApi: { arkhamdb: 'https://arkhamdb.com/api/public', arkhamBuild: 'https://api.arkham.build/v1/public/share' },
  listPage: 80,
};
