/* 탭 바꾸기와 첫 불러오기. 탭 모듈은 init(한 번) · show(탭을 열 때마다) 를 낸다. */
MKH.app = (function () {
  const TABS = { sheet: MKH.sheet, custom: MKH.custom, dex: MKH.dex, scen: MKH.scenario };

  function status(message) {
    document.getElementById('status').textContent = message;
  }

  function open(name) {
    Object.keys(TABS).forEach((key) => {
      document.getElementById('tab-' + key).hidden = key !== name;
    });
    document.querySelectorAll('#tabs button').forEach((button) => button.classList.toggle('on', button.dataset.tab === name));
    TABS[name].show();
  }

  async function boot() {
    try {
      await MKH.data.loadBase();
    } catch (error) {
      status(error.message);
      return;
    }
    status('');
    Object.values(TABS).forEach((tab) => tab.init());
    document.getElementById('tabs').addEventListener('click', (event) => {
      const button = event.target.closest('[data-tab]');
      if (button) {
        open(button.dataset.tab);
      }
    });
    open((location.hash.match(/tab=(\w+)/) || [])[1] in TABS ? location.hash.match(/tab=(\w+)/)[1] : 'sheet');
  }

  return { status, open, boot };
})();
MKH.app.boot();
