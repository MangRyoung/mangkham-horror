/* 탭 바꾸기와 첫 불러오기. 탭 모듈은 init(한 번) · show(탭을 열 때마다) 를 낸다. */
MKH.app = (function () {
  const TABS = { sheet: MKH.sheet, team: MKH.team, custom: MKH.custom, dex: MKH.dex, scen: MKH.scenario };
  let current = 'sheet';

  function status(message) {
    document.getElementById('status').textContent = message;
  }

  function open(name) {
    current = name;
    status('');
    Object.keys(TABS).forEach((key) => {
      document.getElementById('tab-' + key).hidden = key !== name;
    });
    document.querySelectorAll('#tabs button').forEach((button) => button.classList.toggle('on', button.dataset.tab === name));
    TABS[name].show();
  }

  /* 팀 DB 에서 받은 뒤처럼 문서가 밖에서 바뀌었을 때 지금 탭을 다시 그린다. */
  function redraw() {
    TABS[current].show();
  }

  function tabFromAddress() {
    const name = (location.hash.match(/tab=(\w+)/) || [])[1];
    return name in TABS ? name : 'sheet';
  }

  async function boot() {
    try {
      await Promise.all([MKH.data.loadBase(), MKH.auto.load(), MKH.logsheet.load()]);
    } catch (error) {
      status(error.message);
      return;
    }
    status('');
    MKH.sign.init();
    await MKH.sign.load();
    Object.values(TABS).forEach((tab) => tab.init());
    document.getElementById('tabs').addEventListener('click', (event) => {
      const button = event.target.closest('[data-tab]');
      if (button) {
        open(button.dataset.tab);
      }
    });
    open(tabFromAddress());
    MKH.sync.pull().catch((error) => status(error.message));
  }

  return { status, open, redraw, boot };
})();
MKH.app.boot();
