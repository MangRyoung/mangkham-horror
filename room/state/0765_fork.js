  /* ── 조각 0765_fork.js — 같은 단계의 장이 여럿인 주요사건 · 주요목적: 다음 장 고르기(갈림) ── */
  /* 12-22 22:12 망령 「주요목적이 진행 방향에 따라 2a 사본 중 하나로 진행되는 데, 그냥 순서대로 박아버림」: 넘기면 다음 단계의 카드가 여럿일 때
     차례대로 넘기지 않고 멈춘다 — deck.fork = [고를 번호…](그동안 deck.done, 지금 칸은 넘긴 장의 뒷면). 고르면 같은 단계의 다른 장은 deck.left 로 빠진다.
     고르는 것은 넘기면 줄의 「다음 장 <번호>」(뒷면 물음의 답) · 「주요목적 빼기」 · 사람(다음 장 고르기 창). 카드 줄 「앞 장: <번호|…>」이 있는 장은 그 장 뒤에만 온다. */
  const threadStage = (code) => (MKH.data.card(code) || {}).stage;

  /* 지금 장(at) 다음 단계의 카드 전부. 단계가 안 적혔거나 지금 장과 같은 단계면(직접 만든 시나리오) 바로 다음 한 장. */
  function stageMates(deck, at) {
    const rest = deck.codes.slice(at + 1);
    const stage = threadStage(rest[0]);
    if (!stage || stage === threadStage(deck.codes[at])) {
      return rest.slice(0, 1);
    }
    /* 두 번 적힌 같은 장(되풀이되는 마지막 장)과, 두 덱에 함께 서는 다른 종류의 장(이스탄불 09570)은 갈림이 아니다. */
    const type = (MKH.data.card(rest[0]) || {}).type_code;
    const mates = rest.filter((code) => threadStage(code) === stage && (MKH.data.card(code) || {}).type_code === type);
    return new Set(mates).size > 1 ? mates : rest.slice(0, 1);
  }

  function forkChoices(deck, at) {
    const mates = stageMates(deck, at);
    const led = mates.filter((code) => {
      const before = MKH.auto.stageBefore(code);
      return !before.length || before.includes(deck.codes[at]);
    });
    return led.length ? led : mates;
  }

  /* 장을 넘긴 바로 뒤(deck.at 은 이미 다음): 갈리면 멈추고, 갈 곳이 하나면 말없이 그 장으로. 멈췄으면 true. */
  function openFork(deck) {
    const mates = stageMates(deck, deck.at - 1);
    if (mates.length < 2) {
      return false;
    }
    const choices = forkChoices(deck, deck.at - 1);
    if (choices.length === 1) {
      settleFork(deck, mates, choices[0]);
      return false;
    }
    Object.assign(deck, { fork: choices, forkMates: mates, done: true });
    return true;
  }

  function settleFork(deck, mates, code) {
    const rest = deck.codes.slice(deck.at).filter((one) => !mates.includes(one));
    deck.left = (deck.left || []).concat({ at: deck.at, codes: mates.filter((one) => one !== code) });
    deck.codes = deck.codes.slice(0, deck.at).concat(code, rest);
    ['fork', 'forkMates', 'done'].forEach((key) => delete deck[key]);
  }

  function chooseFork(table, deckName, code) {
    const deck = table[deckName];
    if (!deck || !(deck.fork || []).includes(code)) {
      return false;
    }
    settleFork(deck, deck.forkMates, code);
    log(table, threadWord(deckName) + '이 「' + nameOf(code) + '」(으)로 넘어갔어요.');
    threadBegins(table, deckName);
    return true;
  }

  /* 고를 장이 「빼기」로 줄었을 때: 하나만 남으면 그 장으로. */
  function trimForks(table) {
    ['act', ...agendaDecks(table)].forEach((deckName) => {
      const deck = table[deckName];
      const left = deck && deck.fork && deck.fork.filter((code) => deck.codes.includes(code));
      if (left && left.length === 1) {
        chooseFork(table, deckName, left[0]);
      } else if (left && left.length) {
        deck.fork = left;
      }
    });
  }

  /* 「이전 장」: 고르기 전이면 넘긴 장을 다시 앞면으로, 고른 뒤면 빠진 같은 단계의 장도 되돌린다. true = 여기서 다 했다. */
  function unFork(deck) {
    if (deck.fork) {
      ['fork', 'forkMates', 'done'].forEach((key) => delete deck[key]);
      deck.at -= 1;
      return true;
    }
    const left = (deck.left || []).find((one) => one.at === deck.at);
    if (left) {
      deck.codes.splice(deck.at + 1, 0, ...left.codes);
      deck.left = deck.left.filter((one) => one !== left);
    }
    return false;
  }

  /* 칸에 적는 장 수: 같은 단계의 여러 판은 한 장으로 센다. */
  function threadLength(deck) {
    const now = deck.at + (deck.fork ? 0 : 1);
    const current = threadStage(deck.codes[now - 1]);
    const seen = [];
    const later = deck.codes.slice(now).filter((code) => {
      const stage = threadStage(code);
      if (!stage || stage === current) {
        return true;
      }
      return !seen.includes(stage) && seen.push(stage);
    });
    return now + later.length;
  }

  /* 넘길 때 필요한 단서가 다 놓여 있었나 — 「단서를 써서 넘겼으면 / 아니면」 뒷면의 일 앞 조건 「[단서로 넘김] 」 · 「[단서 없이 넘김] 」. */
  function notePaid(table, deckName) {
    if (deckName === 'act') {
      const need = actNeed(table);
      table.actPaid = need > 0 && (table.act.clues || 0) >= need;
    }
  }

