/* 화면 뿌리. 제작기 사이트에서는 문서 그 자체, 세션 노트 · 웹툴 안에 붙을 때는 그쪽이 만들어 준 묶음(shadow root)이다.
   조각들은 document 를 바로 뒤지지 않고 여기를 거친다 — 붙은 쪽 화면과 id · 스타일이 섞이지 않게. */
MKH.dom = (function () {
  let root = document;

  function mount(nextRoot) {
    root = nextRoot;
  }

  function byId(id) {
    return root.getElementById(id);
  }

  /* 붙은 묶음과 바깥 문서(웹툴 채팅 카드처럼 묶음 밖에 그린 조각) 양쪽에서 찾는다. */
  function all(selector) {
    const found = Array.from(root.querySelectorAll(selector));
    return root === document ? found : found.concat(Array.from(document.querySelectorAll(selector)));
  }

  return { mount, byId, all };
})();
