  /* ── 조각 079999_zzzasides.js — 시나리오 도중의 막간 ── */
  /* 12-23 02:00 망령 「시나리오 막간들도 이런 케이스들 다 검토해」: 뒷면이 여는 막간은 판 위 막간 칸(table.interlude 의 aside)에 뜬다.
     마치면 고른 것 · 켠 표시가 table.asides[id] = { marks, answers } 에 남고, 그 시나리오의 「막간 뒤 <id>: …」 줄이 이어진다. */
  function beginAside(table, id) {
    table.interlude = { aside: id, answers: guideAnswers(table, id), done: false };
  }

  function stepAside(table, step) {
    beginAside(table, step.id);
    autoLog(table, '시나리오 막간을 판 위에 폈어요 — 다 같이 읽고 고른 뒤 「이야기를 마치고 계속하기」를 눌러 주세요.');
  }

  /* 막간에서 그 답을 골랐거나(답의 id) 그 표시가 켜졌나. 떼어 낸 표시는 'out'. 「이름=수」면 그 수인가(안 세었으면 0). */
  function asideSaid(table, word) {
    const [name, count] = word.split('=');
    if (count !== undefined) {
      const counts = Object.values(table.asides || {}).flatMap(({ marks }) =>
        Object.keys(marks)
          .filter((key) => key.endsWith('/' + name))
          .map((key) => marks[key]),
      );
      return Number(counts.pop() || 0) === Number(count);
    }
    const marked = ({ marks }) => Object.entries(marks).some(([key, value]) => key.endsWith('/' + word) && value && value !== 'out');
    const picked = ({ answers }) => Object.values(answers).flat().includes(word);
    return Object.values(table.asides || {}).some((one) => marked(one) || picked(one));
  }

  /* 막간에서 잃은 탐사대원 — 조종하던 조사자의 플레이 영역에서도 게임에서 뺀다(얼음 대륙의 막간 셋). */
  function losePartners(table, codes) {
    seatList(table).forEach((seat) =>
      seat.play
        .filter((item) => codes.some((code) => sameCard(item.code, code)))
        .forEach((item) => {
          freeSeals(table, item);
          shedAttached(table, item);
          seat.play = seat.play.filter((one) => one !== item);
          table.lostFrom = Object.assign({}, table.lostFrom, { [item.code]: seat.id });
          autoLog(table, seat.name + ': 「' + nameOf(item.code) + '」을(를) 게임에서 뺐어요.');
        }),
    );
  }

  function endAside(table, id, { name, marks, answers, rows, bag, lost = [] }) {
    delete table.interlude;
    table.asides = Object.assign({}, table.asides, { [id]: { marks: marks || {}, answers: answers || {} } });
    log(table, '시나리오 막간 「' + name + '」을(를) 마쳤어요.');
    takePrep(table, rows, '막간');
    losePartners(table, lost);
    Object.entries(bag).forEach(([token, by]) => stepCampaignBag(table, { token, by }));
    const own = MKH.auto.asideSteps(table.ref, table.answers, id);
    const back = table.returned ? MKH.auto.asideSteps('return:' + table.ref, table.answers, id) : [];
    const steps = own.concat(back);
    if (!steps.length) {
      return;
    }
    if (!autoOn(table)) {
      log(table, '알림 — 자동 처리가 꺼져 있어 막간 뒤의 일은 글대로 손으로 해 주세요.');
      return;
    }
    runSteps(
      table,
      table.ref,
      steps.filter((step) => stepApplies(table, step)),
    );
    settleBoard(table);
  }

  Object.assign(SETUP_STEPS, { midInterlude: stepAside });
  ['midInterlude'].forEach((op) => (STEP_WORDS[op] = () => ''));
  STEP_GUARD_CHECKS.asideSaid = (table, step) => step.asideSaid.some((word) => asideSaid(table, word));
