  /* ── 조각 079999_zvoid.js — 판을 떠나면 추격 영역으로 가는 적 · 그 적에게서 떨어지지 않는 카드(미스캐토닉 박물관) ── */
  /* 12-22 22:10 · 22:18 망령 「공포의 추격자는 쓰러지면 추격 영역으로 보낸다 · 어둠의 피조물은 공포의 추격자에게 절대 떨어지지 않는다」:
     카드 줄 「떠나면 추격 영역으로」인 적은 어떻게 판을 떠나든 버린 더미 대신 추격 영역(table.pursuit — 카드 글의 「공허」)으로 간다(throwFoes 한 곳에서).
     「붙은 적: 안 떨어짐」인 카드는 대상이 판을 떠나도 버리지 않고 대상의 번호와 함께 적어 뒀다가(table.clung [{ host, card }]) 그 적이 판이나 추격 영역에 있으면 바로 다시 붙인다. */
  const STUCK_RULE = '안 떨어짐';

  function isStuck(code) {
    return MKH.auto.hostRules(code).includes(STUCK_RULE);
  }

  function goesToPursuit(code) {
    return MKH.auto.leavesToPursuit(code);
  }

  /* 피해 · 파멸 · 단서는 판을 떠날 때 치운다(적 카드만 간다). */
  function foeToVoid(table, enemy) {
    table.pursuit = (table.pursuit || []).concat([{ uid: nextUid(table), code: enemy.code, damage: 0, exhausted: false, at: '', engaged: '' }]);
    table.pursuitOn = true;
    clingBack(table);
    autoLog(table, MKH.text.josa('「' + nameOf(enemy.code) + '」이(가) 버린 더미 대신 추격 영역(공허)으로 갔어요.'));
  }

  function rememberStuck(table, hostCode, cards) {
    table.clung = (table.clung || []).concat(cards.map((card) => ({ host: hostCode, card })));
  }

  /* 적어 둔 카드를 주인 적에게 도로 붙인다 — 그 적이 판에도 추격 영역에도 없으면 기다린다. */
  function clingBack(table) {
    const waiting = table.clung || [];
    if (!waiting.length) {
      return;
    }
    table.clung = waiting.filter(({ host, card }) => {
      const enemy = table.enemies.concat(table.pursuit || []).find((one) => sameCard(one.code, host));
      if (enemy) {
        enemy.attached = (enemy.attached || []).concat([card]);
      }
      return !enemy;
    });
  }

  /* 판 밖에 있어도 셀 수 있는 붙은 카드(「even if it is out of play」): 판 · 추격 영역의 적에 붙은 것과 기다리는 것. */
  function stuckCards(table) {
    return table.enemies
      .concat(table.pursuit || [])
      .flatMap((enemy) => enemy.attached || [])
      .concat((table.clung || []).map((one) => one.card));
  }

  /* 아직 따로 둔 카드(처음 나오기 전의 어둠의 피조물)에 놓는 토큰: 카드가 번호뿐이라 적어 뒀다가 붙을 때 얹는다. */
  function tokensOnAside(table, code, kind, by) {
    if (!table.aside.includes(code)) {
      return false;
    }
    table.asideTokens = table.asideTokens || {};
    const mine = Object.assign({}, table.asideTokens[code]);
    mine[kind] = Math.max(0, (mine[kind] || 0) + by);
    table.asideTokens[code] = mine;
    autoLog(table, '따로 둔 「' + nameOf(code) + '」 — ' + SELF_TOKEN_WORDS[kind] + ' ' + mine[kind] + '개(판에 나올 때 얹어요).');
    return true;
  }

  function takeAsideTokens(table, code) {
    const mine = (table.asideTokens || {})[code] || {};
    if (table.asideTokens) {
      delete table.asideTokens[code];
    }
    return mine;
  }

  /* 「조우 덱 · 버린 더미 · 공허에서 찾아」: 추격 영역에서는 이 규칙의 적만 꺼낸다(요스의 심연 같은 추격 영역의 적은 제 글로만 나온다). */
  function voidFoe(table, fits) {
    return (table.pursuit || []).find((enemy) => goesToPursuit(enemy.code) && fits(enemy.code)) || null;
  }

  /* 조우 덱에서 찾는 창에도 같이 보인다(「공허에서도 찾는다」) — 꺼내면 뽑은 것처럼 내 장소에 나와 교전. */
  function voidEntries(table) {
    return (table.pursuit || []).map((enemy, index) => ({ pile: 'pursuit', index, code: enemy.code })).filter((entry) => goesToPursuit(entry.code));
  }

  function takeVoid(table, seat, index) {
    const enemy = (table.pursuit || [])[index];
    if (enemy && seat && seat.at) {
      fromPursuit(table, enemy.uid, seat.at, seat.id);
      shuffle(table.enc.deck);
    }
  }

  /* 일 「적에 어디서든 붙이기 <번호>」(어둠의 명령): 판 · 추격 영역의 그 적에, 아직 없으면 나올 때 붙게 적어 둔다. 공개한 줄에서 뺀다. */
  function effectAttachAnywhere(table, seat, item, effect) {
    if (item.shown !== undefined) {
      table.enc.shown = shownList(table).filter((one, at) => at !== item.shown);
    }
    rememberStuck(table, effect.codes[0], [{ code: item.code, owner: '' }]);
    clingBack(table);
    const waits = (table.clung || []).some((one) => one.card.code === item.code);
    autoLog(
      table,
      MKH.text.josa(
        '「' + nameOf(item.code) + '」을(를) 「' + nameOf(effect.codes[0]) + '」에 붙였어요' + (waits ? '(그 적이 나오면 붙은 채로 나와요).' : '.'),
      ),
    );
  }

  CARD_EFFECTS.attachAnywhere = effectAttachAnywhere;
