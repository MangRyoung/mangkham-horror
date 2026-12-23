/* 웹툴(oremas) 안에서 js/app.js · js/sign.js 를 대신하는 조각. 알림은 웹툴 알림 띠로, 「나」는 그 방의 자리로 읽는다.
   탁자는 웹툴 방 상태의 battle.mkh 에 담긴다 — 서버 규칙이 자리에 앉은 PL 에게도 battle 아래 쓰기를 열어 둔 자리다.
   12-09 망령 「다 같이 하는 거라 GM 이란 개념이 잘 없지」: 판 조작은 GM 이든 자리에 앉은 PL 이든 누구나 한다.
   동기화는 웹툴 방의 기존 통로(setDiff → 쓰기 줄 → 방 신호)만 쓴다. 새 실시간 통로를 만들지 않는다(요금). */
MKH.host = (function () {
  const app = () => window.OM_APP;
  const TABLE_PATH = ['battle', 'mkh'];
  /* 바뀐 칸만 올리려고 내려가는 깊이: 탁자 → 묶음(agenda · seats …) → 자리 하나. 그 아래(배열 · 카드 목록)는 통째로. */
  const DIFF_DEPTH = 3;

  function state() {
    return app().ST.state || {};
  }

  function table() {
    return (state().battle || {}).mkh || null;
  }

  function isGm() {
    return app().ST.role === 'gm';
  }

  function seatId() {
    return isGm() ? '' : app().ST.seat || '';
  }

  function canAct() {
    return isGm() || Boolean(app().ST.seat);
  }

  /* 고친 사본(after)과 고치기 전(before)을 견줘 바뀐 칸만 방에 쓴다. */
  function write(before, after) {
    return app().setDiff(TABLE_PATH, before || undefined, after, DIFF_DEPTH);
  }

  function clear() {
    return app().set(TABLE_PATH, null);
  }

  /* 시트의 스탠딩들을 웹툴 화자의 표정 목록으로: 「기본」(스탠딩 칸) + 이름 붙은 표정 스탠딩(그림이 있는 것만). */
  function standsOf(sheet) {
    const base = sheet.standing ? [{ label: '기본', src: sheet.standing, point: 0 }] : [];
    const moods = (sheet.stands || []).filter((stand) => stand.src).map((stand) => ({ label: stand.label || '표정', src: stand.src, point: 0 }));
    return base.concat(moods);
  }

  /* mkh 표시를 보고 웹툴 rp_ui 가 이 조사자를 화자로 읽는다(자리에 앉은 PL 은 자기 조사자로, GM 은 화자 줄에서 골라 말한다). */
  /* 조사자를 웹툴의 화자(RP 스탠딩 · 초상)로도 올린다. 시노비 방이 닌자를 올리는 것과 같은 자리(battle.trainers). */
  function putSpeakers(sheets) {
    const trainers = (state().battle || {}).trainers || {};
    const ops = sheets.map((sheet) => {
      const investigator = MKH.data.card(sheet.investigator) || {};
      const stands = standsOf(sheet);
      const kept = (trainers[sheet.id] || {}).standActive || 0;
      const speaker = {
        name: sheet.name || investigator.name || '',
        image: sheet.portrait || investigator.portrait || '',
        stands,
        standActive: kept < stands.length ? kept : 0,
        side: 'left',
        mkh: true,
      };
      return [['battle', 'trainers', sheet.id], Object.assign({}, trainers[sheet.id], speaker)];
    });
    return app().setMany(ops);
  }

  /* 방 채팅에 남기는 한 줄. mkh = 채팅 카드 자료(room/log.js 가 그린다 — 웹툴은 줄의 data.mkh 를 보고 연결 줄을 거쳐 부른다). */
  function say(text, mkh) {
    app().sysLog(text, 'battle', mkh ? { mkh } : undefined);
  }

  /* 지도 판 양옆의 대사창(웹툴 rp_ui 의 배틀 말풍선) 켜고 끄기 — 설정은 웹툴 것 하나를 같이 쓴다. 켜졌는지를 돌려준다. */
  function sayOn() {
    return window.OM_RP_UI.bsayOn();
  }

  function sayToggle() {
    return window.OM_RP_UI.bsayToggle();
  }

  /* 매트의 「표정 · 감정」 줄이 쓰는 것(12-09 망령 「표정 감정표현 기능도 쓰기 쉽게」) — 화자 · 표정 · 감정 연출은 웹툴 것을 그대로 부른다.
     moods: 그 조사자의 표정 이름들과 지금 표정 · 감정 목록 [[열쇠, 이름]]. */
  function moods(seatKey) {
    const emotes = Object.values(window.OM_EMO ? window.OM_EMO.E : {}).map((emote) => [emote.k, emote.ko]);
    const speech = window.OM_RP_UI;
    return Object.assign({ emotes }, speech.standsOfKey ? speech.standsOfKey(seatKey) : { labels: [], active: 0 });
  }

  function standSet(seatKey, index) {
    return window.OM_RP_UI.standSetKey(seatKey, index);
  }

  function emote(seatKey, key) {
    window.OM_RP_UI.emoteKey(seatKey, key);
  }

  /* 12-13 망령 「GM 으로 진행할 때 화자 변경 좀 편했으면」: 판 위의 적(이름)을 웹툴 채팅 화자로. 아무 화자로나 말할 수 있는 것은 GM 뿐이라 GM 에게만. */
  function canSpeakAs() {
    return isGm() && Boolean(window.OM_RP_UI && window.OM_RP_UI.speakAs);
  }

  function speakAs(name) {
    window.OM_RP_UI.speakAs('npc:' + name);
  }

  return { table, isGm, seatId, canAct, write, clear, putSpeakers, say, sayOn, sayToggle, moods, standSet, emote, canSpeakAs, speakAs };
})();

MKH.app = {
  status(message, ms) {
    if (message) {
      window.OM_APP.toast(MKH.text.josa(message), ms);
    }
  },
  redraw() {
    MKH.room.redraw();
  },
};

MKH.sign = {
  me: {
    get name() {
      return MKH.host.seatId();
    },
    get hash() {
      return MKH.host.seatId();
    },
    get gm() {
      return MKH.host.isGm();
    },
  },
  canEdit: () => MKH.host.canAct(),
};
