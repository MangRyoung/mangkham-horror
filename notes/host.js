/* 세션 노트 안에서 js/app.js · js/sign.js 를 대신하는 조각. 알림은 세션 노트의 알림 띠로, 「나」와 GM 은 그 방의 자리와 GM 으로 읽는다. */
MKH.app = {
  status(message) {
    if (message) {
      window.NT.toast(message);
    }
  },
  redraw() {
    MKH.notes.redraw();
  },
};

MKH.sign = {
  me: {
    get name() {
      return window.NT.me();
    },
    get hash() {
      return window.NT.me();
    },
    get gm() {
      return window.NT.gm();
    },
  },
  canEdit: (doc) => MKH.store.canEdit(doc),
};
