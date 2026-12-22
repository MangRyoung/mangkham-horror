  /* ── 조각 045_atlas.js — 진홍색 열쇠의 세계지도: 도시 고르기 · 여행(시간 · 상태 보고서) · 닿은 곳에서 할 일 ── */
  /* 12-23 02:01 망령 「진홍빛 열쇠 세계지도 탐사랑 게임 진행 북, 그리고 날짜 처리, 그에 관련된 시나리오 처리 되있어?」 · 02:10 「ui도 이쁘게 잘 해놓고」:
     판 위 칸(table.atlas = { run, pick, extra, stamp }) — 막간 칸처럼 모두에게 같이 보이고 누구나 고른다. 그리기는 js/atlas.js · room/dialogs.js atlasBoardHtml.
     「여행하기」는 막간 「여행하는 동안…」(data/story/tskc.json travelling)을 걷는다: 시간을 적고, 넘어선 상태 보고서를 읽고, 진행 기록에 여행 하나로 남긴다. */
  const atlas = () => MKH.atlas;
  const TRAVEL_SCENE = 'travelling';
  /* 한 일 · 기록에서 읽은 것뿐이면 사람이 읽을 것이 없다. */
  const QUIET_NODES = ['did', 'facts'];

  /* 이 탁자의 진행이 진홍색 열쇠인가(그 사이에 낀 외전도). */
  const onAtlas = () => Boolean(table()) && MKH.campaign.campaignHere(MKH.store.get('campaigns', liveRun()), table().scen) === atlas().CAMP;

  async function openAtlas() {
    ui.opened = true;
    try {
      await Promise.all([atlas().load(), story().load(atlas().FOLDER), MKH.logbook.load(), MKH.store.load()]);
    } catch (error) {
      MKH.app.status('세계지도 자료를 받지 못했어요: ' + error.message);
      return;
    }
    dialogs().close();
    const run = liveRun() || dialogs().finishPick.run || (MKH.store.list('campaigns')[0] || {}).id || '';
    change((next) => {
      next.interlude = undefined;
      next.atlas = { run, pick: '', extra: 0, stamp: 0 };
    });
    lookAtAtlas();
  }

  /* 휴대폰 폭에서는 판이 아래에 있어 연 사람의 화면을 지도로. */
  function lookAtAtlas() {
    const board = root().querySelector('.interboard');
    if (board) {
      board.scrollIntoView({ block: 'start' });
    }
  }

  const changeAtlas = (more) => change((next) => (next.atlas = Object.assign({}, next.atlas, more)));

  /* 다른 사람이 여행 · 손 고치기를 적으면(stamp) 이 화면도 진행을 다시 받는다. */
  function followAtlas(stamp) {
    if (stamp && ui.atlasStamp !== stamp) {
      ui.atlasStamp = stamp;
      MKH.store.load().then(show, () => {});
    }
  }

  function atlasBoard(current) {
    const open = current.atlas;
    if (!open) {
      return '';
    }
    const data = story().ready(atlas().FOLDER);
    if (!data || !atlas().ready()) {
      Promise.all([atlas().load(), story().load(atlas().FOLDER)]).then(show, () => MKH.app.status('세계지도 자료를 받지 못했어요.'));
      return dialogs().atlasWaitHtml();
    }
    followAtlas(open.stamp);
    return dialogs().atlasBoardHtml(open, MKH.store.get('campaigns', open.run), data, Boolean(ui.atlasFix));
  }

  /* 「여행하기」: 걷는 막간의 trip = { from, to, by, n } — by 는 길의 시간 + 외전에 드는 시간. */
  function atlasGo() {
    const open = table().atlas;
    const run = MKH.store.get('campaigns', open.run);
    const state = atlas().stateOf(run);
    const { cost } = atlas().routes(state)[open.pick];
    const trip = { from: state.here, to: open.pick, by: cost + (open.extra || 0), n: state.trips.length + 1 };
    const names = [trip.from, trip.to].map((id) => atlas().place(id).name);
    const interlude = {
      id: TRAVEL_SCENE,
      folder: atlas().FOLDER,
      name: `여행 — ${names[0]} → ${names[1]} (시간 ${trip.by})`,
      before: [],
      run: open.run,
      answers: {},
      done: false,
      trip,
    };
    const walk = walkInterlude(Object.assign({}, table(), { interlude }), story().ready(atlas().FOLDER));
    /* 읽을 상태 보고서가 없으면 바로 적고 닿는다. */
    if (walk.nodes.every((node) => QUIET_NODES.includes(node.kind))) {
      writeTrip(interlude, walk);
      return;
    }
    change((next) => (next.interlude = interlude));
    lookAtAtlas();
  }

  async function writeTrip(interlude, walk) {
    await writeStory(interlude, interlude.run, walk);
    dialogs().close();
    if (dialogs().finishPick.done) {
      ui.atlasStamp = Date.now();
      change((next) => {
        next.interlude = undefined;
        next.atlas = { run: interlude.run, pick: '', extra: 0, stamp: ui.atlasStamp };
      });
      lookAtAtlas();
    }
  }

  /* 손으로 고치기(시간 ± · 지금 있는 곳 · 들른 곳 · 허가) — 기록지와 같은 길로 모았다가 올린다. */
  function atlasEdit(edit) {
    queueBook(table().atlas.run, edit);
    show();
  }

  const ATLAS_ACTIONS = {
    atlasOpen: openAtlas,
    atlasClose: () => change((next) => (next.atlas = undefined)),
    atlasPick: (data) => {
      changeAtlas({ pick: table().atlas.pick === data.id ? '' : data.id, extra: 0 });
      root().querySelector('.atplace').scrollIntoView({ block: 'nearest' });
    },
    atlasExtra: (data) => changeAtlas({ extra: Math.max(0, (table().atlas.extra || 0) + Number(data.by)) }),
    atlasGo,
    atlasFix: () => {
      ui.atlasFix = !ui.atlasFix;
      show();
    },
    atlasTime: (data) =>
      atlasEdit((run) => {
        run.book = run.book || {};
        const book = (run.book[atlas().CAMP] = run.book[atlas().CAMP] || {});
        book.time = Math.max(0, (Number(book.time) || 0) + Number(data.by));
      }),
    atlasMark: (data) => atlasEdit((run) => atlas().edit(run, data.what, data.id)),
    /* 외전 도시에 닿았을 때: 펴기 창을 외전 이름 찾기로. */
    atlasSide: () => {
      Object.assign(dialogs().setupPick, { ref: '', query: '', run: table().atlas.run });
      openSetup();
    },
  };

