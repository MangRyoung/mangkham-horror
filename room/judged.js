/* 펴기 전 물음의 답을 진행 기록에서 읽기 — 구문 「기록 판단 <키>: …」 · 하고 있는 탁자의 뒷면 물음(peek).
   12-23 03:34 망령 「진홍색 열쇠처럼 시나리오 특수 기믹 있는거 그 외 있으면 정비 해두고」(기록에 따라 갈리는 준비): 캠페인 안내가 그 자리에서 보는 조건을
   그대로 물어본다(js/guiderun.js probe — 막간 · 결말을 걷는 것과 한 벌). 안내 자료를 아직 못 받았거나 진행이 없으면 ''(첫 답이 골라진다). */
MKH.tablejudge = (function () {
  const story = () => MKH.tablestory;
  const HEADS = '조사자';
  const places = {};

  /* 안내 자료를 받아 둔다. 새로 받았을 때만 done 을 부른다. */
  async function need(reference, done) {
    if (places[reference] !== undefined || !reference) {
      return;
    }
    places[reference] = '';
    const { folder } = await story().placeOf(reference);
    if (folder) {
      await story().load(folder);
      places[reference] = folder;
      done();
    }
  }

  /* 「예」 · 「2」 · 「0~5」 · 「그밖」 가운데 지금 값과 맞는가. */
  function fits(value, want) {
    const [, low, high] = /^(-?\d+)~(\d+)$/.exec(want) || [];
    return low === undefined ? String(value) === want : typeof value === 'number' && value >= Number(low) && value <= Number(high);
  }

  /* pick = 펴기 창에서 고른 것 { ref, edition, difficulty, sheets, answers }. 아직 탁자가 없으니 고른 시트로 앉은 것처럼 만든다. */
  function seated(pick) {
    const ids = pick.sheets || [];
    const seats = ids.map((id) => MKH.store.get('sheets', id)).filter(Boolean);
    return {
      ref: pick.ref,
      scen: pick.ref,
      name: '',
      returned: pick.edition === 'return',
      difficulty: pick.difficulty,
      answers: pick.answers,
      order: seats.map((sheet) => sheet.id),
      seats: Object.fromEntries(seats.map((sheet) => [sheet.id, { id: sheet.id, name: sheet.name, code: sheet.investigator }])),
      enemies: [],
    };
  }

  function valueOf(check, pick, asked) {
    return check.what === HEADS ? (pick.sheets || []).length : MKH.guiderun.probe(asked.data, asked.scene, check.what, asked.ctx);
  }

  /* 안내의 어느 장면을 무슨 형편으로 볼지. 진행이 없으면 null. */
  function askedOf(pick, run) {
    const data = story().ready(places[pick.ref] || '');
    if (!data || !run) {
      return null;
    }
    const table = seated(pick);
    return { data, scene: story().sceneOf(data, table, run), ctx: story().contextOf(table, { run, data, skip: pick.ref }) };
  }

  /* 물음 하나의 답 — 확인이 모두 맞는 첫 답. */
  function answerOf(line, pick, run) {
    const seatsOnly = line.rows.every((row) => row.checks.every((check) => check.what === HEADS));
    const asked = askedOf(pick, run);
    if (!asked && !seatsOnly) {
      return '';
    }
    const row = line.rows.find(({ checks }) => checks.every((check) => fits(valueOf(check, pick, asked), check.want)));
    return row ? row.answer : '';
  }

  /* 하고 있는 탁자에서 본 진행 기록 { state(js/guidestate.js), rows(이 캠페인에서 끝낸 것들) } — 진행을 이어 두지 않았거나 안내 자료가 아직이면 null.
     지금 하는 시나리오의 전 기록은 뺀다. */
  function peek(table) {
    const run = table.run ? MKH.store.get('campaigns', table.run) : null;
    const { data } = (run && story().readyFor(table.ref)) || {};
    if (!data) {
      return null;
    }
    const scene = story().sceneOf(data, table, run);
    const skip = story().recordKey(data, table.ref, scene);
    const camp = MKH.campaign.campaignHere(run, table.scen || table.ref);
    return {
      state: MKH.guiderun.peek(data, scene, story().contextOf(table, { run, data, skip })),
      rows: MKH.campaign.historyOf(run, camp, skip).rows,
    };
  }

  return { need, answerOf, peek };
})();
