  /* ── 조각 036_placepick.js — 장소를 고르는 결정 · 대상 고르기는 그림 타일 창이 아니라 판 위에서 ── */
  /* 12-23 22:46 망령(팀 제보) 「장소 배치를 뭉개고 그냥 카드를 제시하는 장소 선택이 남아있네요」(호위): 12-17 의 「나와있는 맵에서 버튼 누르라고」를
     후보에 장소가 있는 모든 고르기에 — openTargets(03_cards)가 여기로 넘긴다. 후보 장소만 빛나고, 장소가 아닌 선택지는 판 위 띠의 단추로 선다. */

  /* 고르기 = { action, source, items, words } — openTargets 가 받은 그대로. */
  function pickTargetPlace(asked) {
    const spots = asked.items.filter((item) => item.place);
    const notes = {};
    spots.forEach((item) => (notes[item.place] = [notes[item.place], item.note].filter(Boolean).join(' / ')));
    pickPlace(placeHint(asked), null, Object.keys(notes));
    ui.placePick.asked = asked;
    ui.placePick.notes = notes;
    ui.placePick.extras = asked.items.filter((item) => !item.place);
    ui.placePick.done = null;
    show();
  }

  function placeHint({ source, words }) {
    const hint = words.hint || words.title || '';
    return (source ? '「' + cardOf(source).name + '」 — ' : '') + (hint ? hint + ' ' : '') + '빛나는 장소를 누르세요.';
  }

  /* 판에서 장소를 눌렀다: 그 장소의 선택지가 하나면 그대로, 여럿이면(같은 장소에 두 가지 일) 그 가운데 고르는 창. */
  function takeTargetPlace(asked, placeUid) {
    const here = asked.items.filter((item) => item.place === placeUid);
    if (here.length === 1) {
      ACTIONS[asked.action]({ id: here[0].id });
      return;
    }
    const name = MKH.data.placeName(rules().placeOf(table(), placeUid));
    openTargets(
      asked.action,
      asked.source,
      here.map((item) => ({ id: item.id, plain: item.text || item.note || name })),
      Object.assign({}, asked.words, { hint: '「' + name + '」에서 할 것을 골라 주세요.' }),
    );
  }

  /* 판 위 띠의 단추: 장소가 아닌 선택지(「안 함」 · 「건너뛰기」 · 「따로 두기」). */
  function takeTargetExtra(index) {
    const { asked, extras } = ui.placePick;
    ui.placePick = null;
    show();
    ACTIONS[asked.action]({ id: extras[index].id });
  }

  /* 고르는 사이에 다른 화면에서 그 결정이 끝났으면 판 고르기도 거둔다. */
  function dropStalePick(current) {
    const asked = ui.placePick && ui.placePick.asked;
    if (!asked || asked.action !== 'decidePick') {
      return;
    }
    const id = asked.items[0].id;
    if (!(current.decides || []).some((entry) => id.startsWith(entry.id + '|'))) {
      ui.placePick = null;
    }
  }
