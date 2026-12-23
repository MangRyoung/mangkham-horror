  /* ── 조각 0766_twin.js — 주요사건 덱 둘(검은 별이 떠오르다) · 나란히 놓이는 주요목적 둘 ── */
  /* 12-22 22:12 망령 「주요목적이 … 순서대로 박아버림」을 훑다 찾음: 검은 별이 떠오르다(03274)는 주요사건 덱이 둘(a · c)인데 한 줄로 쌓였다.
     안내서 「두 개의 주요사건 덱」 — 「지금 주요사건」에 놓일 파멸은 둘 중 고른 쪽에(table.doomAsk 띠), 다른 카드의 파멸은 두 덱 모두에 센다,
     하나를 넘겨도 다른 주요사건의 파멸은 남는다. 칸 · 넘기기는 세력 덱(table.tracks)과 같이 쓰되 table.sharedDoom 이면 이 규칙으로 센다. */
  function stepTwinAgendas(table, step) {
    table.tracks = step.decks.map((one, index) => ({ deck: index ? 'agenda' + (index + 1) : 'agenda', name: one.name }));
    step.decks.forEach((one, index) => {
      table.aside = table.aside.filter((code) => !one.codes.includes(code));
      table[table.tracks[index].deck] = { codes: one.codes.filter((code) => !(table.goneCodes || []).includes(code)), at: 0, doom: 0 };
    });
    table.sharedDoom = true;
    delete table.goneCodes;
  }

  /* 세팅 일 「세트 하나 무작위로 빼기 flood|vortex」: 두 더미 가운데 하나를 골라 그 세트의 카드를 모두 게임에서 뺀다. */
  function stepPurgeOneSet(table, step) {
    const gone = shuffle(step.sets)[0];
    const fits = (code) => (MKH.data.card(code) || {}).encounter_code === gone;
    table.goneCodes = MKH.data.state.encounter.filter((card) => card.encounter_code === gone).map((card) => card.code);
    table.aside = table.aside.filter((code) => !fits(code));
    table.enc.deck = table.enc.deck.filter((code) => !fits(code));
    (table.piles || []).forEach((pile) => (pile.codes = pile.codes.filter((code) => !fits(code))));
    table.places = table.places.filter((place) => !fits(place.code));
  }

  /* 「지금 주요사건」에 파멸 n — 덱이 둘이면 어느 쪽인지 물을 몫으로 쌓아 둔다. */
  function doomToAgenda(table, count) {
    if (doomToFoe(table, count)) {
      return;
    }
    if (table.sharedDoom && count > 0) {
      table.doomAsk = (table.doomAsk || 0) + count;
      return;
    }
    table.agenda.doom = Math.max(0, table.agenda.doom + count);
  }

  function twinMythos(table) {
    table.doomCheck = true;
    doomToAgenda(table, 1);
    log(table, '신화 단계: 파멸 1 을 두 주요사건 중 하나에 놓아요 — 판 위 띠에서 골라 주세요. 그 뒤 조사자마다 조우 카드를 뽑아 주세요.');
  }

  function twinDoomPut(table, deckName) {
    table.doomAsk -= 1;
    table[deckName].doom += 1;
    log(table, '「' + nameOf(table[deckName].codes[table[deckName].at]) + '」에 파멸 1.');
    if (!table.doomAsk) {
      const check = Boolean(table.doomCheck);
      delete table.doomAsk;
      delete table.doomCheck;
      twinDoomCheck(table, check);
    }
  }

  /* 한도 확인: 다른 카드의 파멸 때문에 둘 다 찼으면 어느 것부터 넘길지는 사람이 고른다(하나를 넘기면 다른 카드의 파멸이 치워지므로). */
  function twinDoomCheck(table, check) {
    const full = agendaDecks(table).filter((deckName) => doomFull(table, deckName));
    const others = full.length > 1 && totalDoom(table, full[0]) > table[full[0]].doom;
    if (check && others) {
      log(
        table,
        '알림 — 두 주요사건이 모두 한도에 닿았어요. 하나를 골라 「다음 장」으로 넘기고, 다른 카드의 파멸을 치운 뒤 남은 하나를 다시 확인해 주세요.',
      );
      return;
    }
    full.forEach((deckName) => table[deckName] && tellDoomFull(table, deckName, check));
  }

  /* 세팅 일 「주요사건 덱 대신 주요목적 <넘긴 장> > <주요목적>」: 그 덱의 나머지를 게임에서 빼고 따로 둔 주요목적을 놓는다. 남은 주요사건 덱이 하나뿐인 주요사건이 된다. */
  function stepAgendaToAct(table, step) {
    const gone = agendaDecks(table).find((deckName) => table[deckName].codes.includes(step.from));
    takeAside(table, step.act);
    table.act = { codes: [step.act], at: 0, clues: 0 };
    if (table.sharedDoom && gone) {
      const kept = agendaDecks(table).find((deckName) => deckName !== gone);
      const rest = table[kept];
      agendaDecks(table).forEach((deckName) => delete table[deckName]);
      table.agenda = rest;
      ['tracks', 'sharedDoom', 'doomAsk', 'doomCheck'].forEach((key) => delete table[key]);
    }
    if (table.flipShow) {
      table.flipShow.deck = 'act';
    }
    autoLog(table, '주요사건 덱 하나를 빼고 주요목적 「' + nameOf(step.act) + '」을(를) 놓았어요.');
  }

  /* 1a · 1c 뒷면이 보는 「다른 쪽 주요사건」: 넘긴 카드가 들지 않은 덱의 지금 장. */
  function otherDeckFits(table, step, code) {
    const other = agendaDecks(table).find((deckName) => !table[deckName].codes.includes(code));
    const deck = other && table[other];
    const doom = deck ? deck.doom || 0 : 0;
    return (
      Boolean(deck) &&
      threadStage(deck.codes[deck.at]) === step.otherDeck.stage &&
      (step.otherDeck.most ? doom <= step.otherDeck.doom : doom >= step.otherDeck.doom)
    );
  }

  /* 화면이 「누구에게 줄까요?」 창을 연다(table 04_flow offerGive). */
  function stepGiveAsk(table, step) {
    step.codes.forEach((code) => liftBeside(table, code));
    step.codes.filter((code) => !table.aside.includes(code) && pullFace(table, code)).forEach((code) => table.aside.push(code));
    table.giveAsk = Array.from(new Set((table.giveAsk || []).concat(step.codes))).filter((code) => table.aside.includes(code));
    /* 헴록 베일의 랜턴 「1인 게임이면 손 칸을 쓰지 않는다」. */
    const alone = step.to === '혼자면 칸 없이';
    const to = alone ? (table.order.length === 1 ? '칸 없이' : '') : step.to;
    if (to) {
      table.giveTo = Object.assign({}, table.giveTo, Object.fromEntries(step.codes.map((code) => [code, to])));
    }
  }

  /* 돌아온 마녀의 시간 · 돌아온 죄악의 응보: 「두 장을 모두 놓고 두 글이 다 작용한다」 — 한 장은 칸에, 다른 장은 옆 덱(table.acts)으로. */
  function stepActBeside(table, step) {
    const deck = table.act;
    if (!(deck.fork || deck.codes).includes(step.code)) {
      return;
    }
    const [other] = (deck.fork || []).filter((code) => code !== step.code);
    if (other) {
      chooseFork(table, 'act', other);
    } else {
      takeFromThread(table, 'act', step.code);
    }
    table.actName = table.actName || nameOf(table.act.codes[table.act.at]);
    table.acts = (table.acts || []).concat({ name: nameOf(step.code) + ' — 다른 판', deck: { codes: [step.code], at: 0, clues: 0 } });
    table.actBeside = true;
    log(table, '주요목적 두 장이 함께 놓였어요 — 두 글이 모두 작용해요(칸의 단추로 바꿔 봐요).');
  }

