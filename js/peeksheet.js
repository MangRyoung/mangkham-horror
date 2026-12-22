/* 12-22 망령 「시트랑 세션노트 쪽 전체적 점검해서 ui, 조작 등 개선」: 좁은 화면의 카드 글.
   넓은 화면은 옆 칸(.peek)에서 읽지만, 좁은 화면은 그 칸이 목록 맨 아래로 밀려 카드를 눌러도 아무 일이 없는 듯 보였다.
   같은 글을 화면 아래에서 올라온 판에 보인다 — 넓은 화면에서는 css(.peeksheet)가 숨긴다. */
MKH.peeksheet = (function () {
  function close(root) {
    const old = root.querySelector('.peeksheet');
    if (old) {
      old.remove();
    }
  }

  /* html 이 비었으면 닫는다. 이미 떠 있으면 글만 바꾼다. */
  function show(root, html) {
    close(root);
    if (!html) {
      return;
    }
    const sheet = document.createElement('div');
    sheet.className = 'peeksheet';
    sheet.innerHTML = '<div class="bar"><b>카드 글</b><span class="sp"></span><button class="mini" data-peekclose="1">닫기</button></div>' + html;
    root.appendChild(sheet);
  }

  return { show, close };
})();
