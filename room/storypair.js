/* 꿈을 먹는 자를 여덟 편으로 할 때 두 갈래를 한 칸에서 같이 걷는 막간(차례표는 js/twoways.js, 그리기는 room/pairview.js).
   12-23 14:38 망령 「손으로 남은거 못해본 것 다 해봐」: 한쪽에서 고른 것이 다른 쪽의 막간을 가르는데(검은 고양이가 전하는 말), 전에는 막간을 갈래마다 따로 펴고 답을 손으로 옮겨야 했다.
   전하는 말의 표시는 js/guidelink.js, 걷는 것은 js/guiderun.js. */
MKH.storypair = (function () {
  const story = () => MKH.tablestory;
  const link = () => MKH.guidelink;
  const { SIDES, ROUNDS } = MKH.twoways;
  /* 막간마다 먼저 읽는 쪽. 에필로그는 두 갈래의 글이 같아 한 번만. */
  const HALVES = { the_black_cat: ['a', 'b'], the_oneironauts: ['b', 'a'], the_great_ones: ['a', 'b'], tde_epilogue: ['a'] };
  const MOST_ROUNDS = 8;

  function seatOf(id, name) {
    const sheet = MKH.store.get('sheets', id) || {};
    const card = MKH.data.card(sheet.investigator) || {};
    return { id, name: name || sheet.name || card.name || '조사자', code: sheet.investigator || '', portrait: sheet.portrait || card.portrait || '' };
  }

  /* 지금 탁자를 저쪽 갈래의 탁자처럼 — 안내 걷기가 그쪽 기록 · 주머니 · 조사자로 읽게 한다. */
  function tableOf(table, run, side) {
    if (MKH.twoways.sideOf(table.ref) === side) {
      return table;
    }
    const done = MKH.twoways.rowsOf(run, side).map((row) => row.code);
    const codes = ROUNDS.map((round) => round[side][0]);
    const last = codes.filter((code) => done.includes(code)).pop() || codes[0];
    const seats = MKH.twoways.lastSeats(run, side).map(([id, row]) => seatOf(id, row.name));
    return Object.assign({}, table, {
      ref: last,
      scen: last,
      order: seats.map((seat) => seat.id),
      seats: Object.fromEntries(seats.map((seat) => [seat.id, seat])),
      victory: [],
      enemies: [],
      aside: [],
      piles: [],
      enc: {},
      campaignBag: {},
    });
  }

  /* 답은 한 칸(table.interlude.answers)에 갈래를 앞말로 단 열쇠로. */
  const tagged = (side, key) => side + '|' + key;
  const answersOf = (answers, side) =>
    Object.fromEntries(
      Object.entries(answers || {})
        .filter(([key]) => key.startsWith(tagged(side, '')))
        .map(([key, value]) => [key.slice(tagged(side, '').length), value]),
    );

  function tagNode(node, side) {
    const facts = node.facts ? { facts: node.facts.map((fact) => Object.assign({}, fact, { key: tagged(side, fact.key) })) } : {};
    return Object.assign({}, node, node.key ? { key: tagged(side, node.key) } : {}, facts);
  }

  const linksIn = (walk) => Object.fromEntries(Object.entries(walk.marks).filter(([key]) => key.startsWith(link().PREFIX)));

  function walkHalf(half, asked, run, heard) {
    const skip = story().entryKey(Object.assign({}, asked, { side: half.side }));
    const ctx = story().contextOf(half.table, { run, data: half.data, skip });
    Object.assign(ctx, { linked: true, paired: true, pairing: half.pairing, marks: Object.assign({}, ctx.marks, heard) });
    return MKH.guiderun.play(half.data, asked.id, '', ctx, answersOf(asked.answers, half.side));
  }

  /* 두 갈래를 번갈아 걷는다 — 서로 전하는 말이 더 바뀌지 않을 때까지. 둘 다 저쪽을 기다리기만 하면(전에 적은 기록이 없는 소식) 먼저 읽는 쪽부터 사람에게 묻는다. */
  function walkHalves(table, asked, run) {
    const halves = HALVES[asked.id].map((side) => ({
      side,
      data: story().ready(SIDES[side].folder),
      table: tableOf(table, run, side),
      links: {},
      pairing: true,
    }));
    const allLinks = () => JSON.stringify(halves.map((half) => half.links));
    for (let left = MOST_ROUNDS; left; left -= 1) {
      const before = allLinks();
      halves.forEach((half) => {
        const heard = Object.assign({}, ...halves.filter((other) => other !== half).map((other) => other.links));
        half.walk = walkHalf(half, asked, run, heard);
        half.links = linksIn(half.walk);
      });
      const stuck = halves.some((half) => half.walk.open) ? null : halves.find((half) => half.walk.stopped && half.pairing);
      if (allLinks() === before && stuck) {
        stuck.pairing = false;
      } else if (allLinks() === before) {
        break;
      }
    }
    return halves;
  }

  /* 막간 칸이 그릴 두 갈래 [{ side, data, table, walk, nodes }] — nodes 의 답 열쇠에는 갈래 앞말이 붙어 있다. */
  function walk(table) {
    const asked = table.interlude;
    return walkHalves(table, asked, MKH.store.get('campaigns', asked.run)).map((half) =>
      Object.assign(half, { nodes: half.walk.nodes.map((node) => tagNode(node, half.side)) }),
    );
  }

  const isPair = (id, reference, run) => Boolean(HALVES[id] && MKH.twoways.sideOf(reference) && run && MKH.twoways.isBoth(run));
  const folders = () => Object.values(SIDES).map((side) => side.folder);
  const load = () => Promise.all(folders().map((folder) => story().load(folder)));
  const ready = () => folders().every((folder) => story().ready(folder));

  return { isPair, walk, load, ready };
})();
