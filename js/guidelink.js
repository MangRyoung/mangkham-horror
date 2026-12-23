/* 이어진 두 캠페인(꿈을 먹는 자 — js/twoways.js)의 안내 걷기: 한쪽에서 고른 것이 다른 쪽의 막간 · 결말로 넘어간다(js/guiderun.js 가 부른다).
   12-23 14:38 망령 「손으로 남은거 못해본 것 다 해봐」: 전에는 「저쪽 조사자들에게 전하세요」 · 「저쪽에 물어보세요」 글만 나왔다.
   전하는 말은 진행 기록의 표시 「link/<이름>」으로 남고(entry.marks), 네 편만 하는지 여덟 편을 번갈아 하는지는 한 번만 묻는다. */
MKH.guidelink = (function () {
  const PREFIX = 'link/';
  const ways = () => MKH.twoways;
  const PROLOGUE = 'tde_prologue';
  const WAYS = [
    { id: 'both', text: '두 갈래를 번갈아 여덟 편', desc: '한쪽에서 고른 것이 다른 쪽으로 저절로 넘어가고, 막간은 두 갈래를 한 칸에서 같이 봐요.' },
    { id: 'half', text: '이 갈래만 네 편', desc: '다른 갈래의 소식이 필요한 곳은 네 편짜리 안내대로 읽어요.' },
  ];

  const sideIn = (walk) => Object.values(ways().SIDES).find((side) => side.folder === walk.data.folder);
  const otherIn = (walk) => Object.values(ways().SIDES).find((side) => side.folder !== walk.data.folder);

  /* 어느 쪽으로 하는지 아직 모르면 걷기 맨 앞에서 묻는다. */
  function askSides(walk) {
    if (!sideIn(walk) || walk.ctx.scene === PROLOGUE || walk.state.sides()) {
      return;
    }
    const key = 'ask:sides';
    const picked = (WAYS.find((way) => way.id === walk.answers[key]) || {}).id || '';
    walk.push({ kind: 'ask', key, title: '「꿈을 먹는 자」를 어떻게 하고 있나요? — 한 번만 물어요', options: WAYS, picked });
    if (picked) {
      walk.state.set(ways().SIDES_MARK, picked);
    } else {
      walk.wait(true);
      walk.stopped = true;
    }
  }

  const sayLine = (walk, text) => walk.push({ kind: 'text', text });
  /* 저쪽에서 온 말(또는 아직 안 온 말 — text 없음)은 제 꼴로 그린다(room/pairview.js). */
  const carryLine = (walk, text) => walk.push({ kind: 'carry', from: otherIn(walk) || ways().SIDES.a, text });

  /* 저쪽에서 온 말: 적혀 있으면 그 갈래로, 두 쪽을 함께 걷는 중(ctx.pairing)인데 저쪽이 아직이면 기다리고, 그 밖에는 사람에게 묻는다(ask). */
  function receive(walk, given, input, { ask, follow }) {
    const told = walk.state.mark(PREFIX + given.id);
    const choices = given.choices || [];
    const choice = choices.find((one) => one.id === told);
    if (choice) {
      carryLine(walk, choice.text);
      follow(choice, input);
    } else if (choices.length && walk.ctx.pairing) {
      carryLine(walk, '');
      walk.stopped = true;
    } else if (choices.length) {
      sayLine(walk, given.manual_prompt || given.linked_prompt || '');
      ask();
    } else if (!told && given.linked_prompt && !walk.ctx.paired) {
      sayLine(walk, given.linked_prompt);
    }
  }

  function send(walk, given) {
    walk.state.set(PREFIX + given.id, given.decision);
    if (given.prompt && !walk.ctx.paired) {
      sayLine(walk, given.prompt);
    }
  }

  /* 진행 기록 여럿에서 넘어온 말만. */
  const marksIn = (rows) =>
    Object.fromEntries(rows.flatMap(({ entry }) => Object.entries(entry.marks || {}).filter(([key, value]) => key.startsWith(PREFIX) && value)));

  return { PREFIX, askSides, receive, send, marksIn };
})();
