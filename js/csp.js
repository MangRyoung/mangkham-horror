/* 12-29 망령 「제작물들 보안조치를 전체적으로 검토하자고」: 글 · 이름에 숨겨 넣은 스크립트가 돌지 못하게, 아래 적힌 곳의 js 파일만 돌게 한다(CSP).
   줄 안 <script> · onclick= 같은 태그 속 처리기는 막히니 js 파일에서 addEventListener 로 쓴다. 바깥 js 를 새로 부르면 여기에 주소를 더한다.
   index.html 에 <meta> 로 바로 적지 않는 까닭: 그러면 브라우저가 js 를 미리 받지 않아 첫 화면이 몇 배 느려진다(재 보니 1초 → 5초). 그래서 맨 앞 js 가 끼워 넣는다. */
(function () {
  const FROM = ["'self'", 'https://mangryoung.github.io', 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/' /* 공유 DB */];
  const meta = document.createElement('meta');
  meta.httpEquiv = 'Content-Security-Policy';
  meta.content = `script-src ${FROM.join(' ')}; object-src 'none'; base-uri 'none'`;
  document.head.appendChild(meta);
})();
