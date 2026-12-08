/* 새 판 알림: version.json 의 값이 이 화면이 열릴 때의 값과 달라지면 위에 띠를 띄운다(4판 제작기와 같은 방식).
   올릴 때마다 tools/bump.sh 로 index.html 과 version.json 의 값을 같이 바꾼다. 3분에 한 번, 정적 파일만 읽는다. */
MKH.verbar = (function () {
  const meta = document.querySelector('meta[name="mkh-version"]');
  const mine = meta ? meta.content : '';
  let shown = false;

  function showBar() {
    shown = true;
    const bar = document.createElement('div');
    bar.className = 'verbar';
    bar.innerHTML = '<span>새 판이 올라왔어요. 새로 고침하면 반영돼요. 만들던 것은 그대로 남아요.</span><button>새로 고침</button>';
    bar.querySelector('button').onclick = () => location.reload();
    document.body.insertBefore(bar, document.body.firstChild);
  }

  async function check() {
    if (shown || !mine) {
      return;
    }
    try {
      const response = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' });
      const latest = response.ok ? (await response.json()).v : '';
      if (latest && latest !== mine) {
        showBar();
      }
    } catch (error) {
      /* 못 읽으면 다음 차례에 다시 본다. */
    }
  }

  setInterval(check, 180000);
  document.addEventListener('visibilitychange', () => document.hidden || check());
  setTimeout(check, 20000);
  return { check };
})();
