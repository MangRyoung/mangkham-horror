/* 웹툴 쪽 화면에 아컴호러를 맞추는 조각 — 탁자(shadow root) 밖, 웹툴 문서에 그린다(스타일은 css/roomlog.css 의 mkw- 이름).
   12-14 망령 「시노비는 포켓몬 측에서 남은 기능들의 호환성 문제가 있던데. 아컴호러는 괜찮은지 살펴봐」: 웹툴의 시트 탭 · RP 아래 띠(굴림 · 대화 · 내 캐릭터) ·
   휴대폰이 포켓몬 트레이너를 찾아서 아컴호러 방에서는 빈 화면이거나 아무 일도 안 했다 — 시노비 방(sg_room 10_tabs)처럼 조사자로 바꾼다.
   웹툴은 연결 줄(js/mkh_link.js)을 거쳐 MKH.room 의 renderSheets · meInfo · rpAct 를 부른다. */
MKH.roomweb = (function () {
  const app = () => window.OM_APP;
  const escape = (text) => MKH.text.escape(text);

  /* 방의 조사자: 탁자에 앉은 차례대로, 탁자가 없으면 웹툴 화자 목록(battle.trainers 의 mkh 칸)에서. [{ id, name, image, seat }] */
  function investigators() {
    const table = MKH.host.table();
    const trainers = (app().ST.state.battle || {}).trainers || {};
    const ids = table && table.order && table.order.length ? table.order : Object.keys(trainers).filter((id) => trainers[id] && trainers[id].mkh);
    return ids.map((id) => {
      const speaker = trainers[id] || {};
      const seat = table && table.seats ? table.seats[id] : null;
      return { id, name: speaker.name || (seat && seat.name) || id, image: speaker.image || '', seat };
    });
  }

  /* 자리의 지금 수치 한 줄: 체력 · 정신력은 남은 것 / 최대. */
  function statusText(seat) {
    if (!seat) {
      return '탁자에 앉지 않음';
    }
    const rules = MKH.tablestate;
    const health = rules.seatStat(seat, 'health');
    const sanity = rules.seatStat(seat, 'sanity');
    const parts = [
      `체력 ${Math.max(0, health - seat.damage)}/${health}`,
      `정신력 ${Math.max(0, sanity - seat.horror)}/${sanity}`,
      `자원 ${seat.resources}`,
      `단서 ${seat.clues}`,
    ];
    return seat.defeated ? '쓰러짐 · ' + parts.slice(0, 2).join(' · ') : parts.join(' · ');
  }

  /* RP 아래 띠의 「내 캐릭터」: 자리 PL 은 내 조사자, GM 은 지금 화자가 조사자일 때 그 조사자. 없으면 null. */
  function meInfo(key) {
    const found = investigators().find((item) => item.id === key);
    return found ? { id: found.id, name: found.name, image: found.image, status: statusText(found.seat) } : null;
  }

  /* 시트 탭 = 「조사자」: 방의 조사자 카드(초상 · 조사자 카드 · 지금 수치 · 차례) — 한 장 보기 · 매트 보기는 탁자 창으로, 시트 고치기는 세션 노트로. */
  function renderSheets(el) {
    const table = MKH.host.table();
    const list = investigators();
    const notes = MKH.store.campId() ? `${window.OM_NOTES.NOTES_URL}#c=${encodeURIComponent(MKH.store.campId())}&v=mkpc` : '';
    const head =
      `<div class="mkw-head"><b>조사자</b><small>${table ? escape(table.name || '') + ' · ' : ''}${list.length}명</small><span class="mkw-sp"></span>` +
      (notes ? `<a class="btn sm" href="${escape(notes)}" target="_blank" rel="noopener">세션 노트 조사자 시트</a>` : '') +
      '</div>';
    const empty = '<div class="lobby muted">아직 방에 조사자가 없어요. 탁자 탭에서 시나리오를 펴면 이어 둔 세션 노트의 조사자 시트를 불러와요.</div>';
    el.innerHTML = `<div class="mkw-sheets">${head}${list.length ? `<div class="mkw-grid">${list.map((item) => cardHtml(table, item)).join('')}</div>` : empty}</div>`;
    el.querySelectorAll('[data-mkw]').forEach((button) => (button.onclick = () => openOnTable(button.dataset.mkw, button.dataset.id)));
  }

  function cardHtml(table, { id, name, image, seat }) {
    const card = seat ? MKH.data.card(seat.code) || {} : {};
    const turn = table && table.active === id;
    const badge = seat && seat.defeated ? '<em class="mkw-off">쓰러짐</em>' : turn ? '<em class="mkw-turn">차례</em>' : '';
    return (
      `<article class="mkw-card f-${escape(card.faction_code || 'neutral')}${seat && seat.defeated ? ' off' : ''}">` +
      `<i class="mkw-face" style="${image ? `background-image:url('${escape(image)}')` : ''}"></i>` +
      `<div class="mkw-info"><b>${escape(name)}${badge}</b><small>${escape(card.name || '')}</small>` +
      `<span class="mkw-stat">${escape(statusText(seat))}</span>` +
      (seat
        ? `<div class="mkw-btns"><button class="btn sm" data-mkw="seatOnePage" data-id="${escape(id)}">한 장 보기</button><button class="btn sm ghost" data-mkw="seatShow" data-id="${escape(id)}">탁자에서 매트 보기</button></div>`
        : '') +
      '</div></article>'
    );
  }

  /* 탁자 탭으로 가서 그 동작(table.js ACTIONS)을 — 탁자가 다 그려진 뒤에. */
  function openOnTable(action, id) {
    app().goView('battle');
    setTimeout(() => MKH.table.act(action, { id }), 0);
  }

  /* RP 아래 띠의 「굴림」 · 「대화」(rp_ui act): 굴림 = 탁자 탭의 판정 고르기, 대화 = 채팅 칸으로(자리 PL 은 내 조사자, GM 은 지금 화자). */
  function rpAct(kind) {
    if (kind === 'roll') {
      openOnTable('testMenu', '');
      return;
    }
    const input = document.getElementById('chatIn');
    if (input) {
      input.focus();
    }
  }

  return { renderSheets, meInfo, rpAct, investigators };
})();
