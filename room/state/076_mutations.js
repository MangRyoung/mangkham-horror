  /* ── 조각 076_mutations.js — 변이(적 위의 자원) · 올린 카드를 무리 카드로 · 기호 토큰의 일 ── */
  /* 12-19 13:10 망령 「그 외에도 손으로 남은거 검토 하란 뜻이야」(외부 신들의 전쟁): 변이 = 적 위에 놓인 자원(enemy.mutations, 적 창의 − + 로도 고친다).
     놓을 때 판에 「변이 더: n」 적(사악한 무리 어미)이 있으면 n 을 더 놓는다. 수치는 「체력 변이마다: +n」 · 「피해 변이마다: +n」(enemyHealth · enemyStrike). */
  function addMutations(table, enemy, count) {
    const extra = count > 0 ? table.enemies.reduce((sum, other) => sum + MKH.auto.mutationExtra(other.code), 0) : 0;
    const before = enemy.mutations || 0;
    enemy.mutations = Math.max(0, before + count + extra);
    if (enemy.mutations !== before) {
      log(table, '변이 — 「' + nameOf(enemy.code) + '」 ' + before + ' → ' + enemy.mutations + (extra ? '(변이 더 +' + extra + ')' : '') + '.');
    }
  }

  /* 적이 한 번 공격할 때의 피해 · 공포(인쇄 수치 + 변이마다 더하는 피해 + 붙은 카드 · 보정). */
  function enemyStrike(table, enemy) {
    const card = (!enemy.facedown && MKH.data.card(enemy.code)) || {};
    const fromMutations = (enemy.mutations || 0) * MKH.auto.perMutation(enemy.code, 'mutationDamage');
    const bonus = enemyBonus(table, enemy);
    return { damage: (card.enemy_damage || 0) + fromMutations + bonus.damage, horror: (card.enemy_horror || 0) + bonus.horror };
  }

  function itemEnemy(table, item) {
    return table.enemies.find((enemy) => enemy.uid === item.uid);
  }

  /* 「변이 ±n」: 이 카드(적)에. */
  function effectMutate(table, seat, item, effect) {
    const enemy = itemEnemy(table, item);
    if (enemy) {
      addMutations(table, enemy, effect.by);
    }
  }

  /* 후보 적 가운데 조사자에게서 가장 가까운 것들(같은 거리면 모두 — 부르는 쪽이 첫 적을 쓰고 알린다). */
  function nearestEnemies(table, seat, pool) {
    const here = seat && placeOf(table, seat.at);
    const far = here ? distancesFrom(table, [here]) : new Map();
    const reach = (enemy) => (far.has(enemy.at) ? far.get(enemy.at) : Infinity);
    const best = Math.min(...pool.map(reach));
    return pool.filter((enemy) => reach(enemy) === best);
  }

  /* 「변이 +n 가장 가까운|모든 <영어 특성>」: 조사자에게서 가장 가까운(같은 거리가 여럿이면 첫 적에 넣고 알림) · 판의 모든 그 특성 적에. */
  function effectMutateTrait(table, seat, item, effect) {
    const pool = table.enemies.filter((enemy) => hasTraitCode(enemy.code, effect.trait));
    if (!pool.length) {
      log(table, '알림 — 「' + nameOf(item.code) + '」: ' + MKH.data.traitName(effect.trait) + ' 적이 판에 없어 변이를 놓지 않았어요.');
      return;
    }
    if (!effect.nearest) {
      pool.forEach((enemy) => addMutations(table, enemy, effect.count));
      return;
    }
    const near = nearestEnemies(table, seat, pool);
    addMutations(table, near[0], effect.count);
    if (near.length > 1) {
      log(table, '알림 — 가장 가까운 ' + MKH.data.traitName(effect.trait) + ' 적이 여럿이에요. 다른 적이면 적 창의 변이 − + 로 옮겨 주세요.');
    }
  }

  /* 「같은 장소 특성 적 변이 +n <영어 특성>」: 이 적과 같은 장소의 그 특성 적마다(자기도). */
  function effectMutateHere(table, seat, item, effect) {
    const self = itemEnemy(table, item);
    if (self) {
      table.enemies
        .filter((enemy) => enemy.at === self.at && hasTraitCode(enemy.code, effect.trait))
        .forEach((enemy) => addMutations(table, enemy, effect.count));
    }
  }

  /* 「같은 장소 조사자마다 피해 변이만큼」: 이 적 위의 변이 수만큼 같은 장소의 조사자마다 피해. */
  function effectHitHereByMutations(table, seat, item) {
    const self = itemEnemy(table, item);
    const count = self ? self.mutations || 0 : 0;
    if (!count) {
      return;
    }
    standingSeats(table)
      .filter((other) => other.at && other.at === self.at)
      .forEach((other) => {
        other.damage += count;
        log(table, other.name + ': 「' + nameOf(self.code) + '」의 변이 ' + count + '만큼 피해 ' + count + '.');
      });
  }

  /* 「변이 n 이상이면 m 덜고 세력 파멸 +k」(낙원의 인도자). */
  function effectMutationCash(table, seat, item, effect) {
    const self = itemEnemy(table, item);
    if (!self || (self.mutations || 0) < effect.at) {
      return;
    }
    self.mutations -= effect.take;
    log(table, '변이 — 「' + nameOf(self.code) + '」에서 ' + effect.take + '을(를) 덜었어요(남은 ' + self.mutations + ').');
    factionDoom(table, MKH.auto.faction(self.code), effect.doom, self.code);
  }

  /* ── 기호 토큰의 일(구문 「토큰 실패|공개 앞|뒤 <토큰>: 일 …」) ──
     실패는 「실패 효과 받기」 때(takeFailEffects), 공개는 판정 중에 뽑은 그 자리에서(drawToken). 하는 사람은 판정하는 조사자, 카드는 참조 카드. */
  function tokenDoRules(table, when, tokens) {
    const side = ['hard', 'expert'].includes(table.difficulty) ? 'back' : 'front';
    return tokens.flatMap((token) => MKH.auto.tokenDos(table.ref, side, token, when));
  }

  function runTokenDos(table, when, tokens, margin = 0) {
    const seat = table.test && table.seats[table.test.seat];
    if (!seat || !autoOn(table)) {
      return;
    }
    const live = tokens.filter((token) => !tokenMuted(table, token));
    tokenDoRules(table, when, live).forEach((rule) => doTokenRule(table, seat, rule, TOKEN_WHEN_WORDS[when] || '', margin));
  }

  const TOKEN_WHEN_WORDS = { 실패: '판정에 실패해 ', 성공: '판정에 성공해 ' };

  /* 기호 토큰의 일을 하는 「이 카드」 = 참조 카드. 자리는 판정하는 조사자의 장소 — 「이 장소 …」 · 「여기 …」가 내 장소로 읽힌다. */
  function tokenItem(table, seat, margin = 0) {
    return { code: table.ref, place: seat.at, margin };
  }

  function doTokenRule(table, seat, rule, words, margin) {
    autoLog(table, seat.name + ': ' + (MKH.text.ICONS[rule.token] || rule.token) + ' 토큰 — ' + words + '참조 카드의 일.');
    runEffects(table, seat, tokenItem(table, seat, margin), rule.effects);
  }

  /* 「버린 더미 맨 위 특성 <영어 특성> 뽑기」: 조우 버린 더미에서 맨 위의 그 특성 카드를 뽑는다 — 판정 중이면 판정을 끝낸 뒤에(drawAfterTest). */
  function effectDrawDiscardTrait(table, seat, item, effect) {
    if (table.test) {
      table.test.drawAfter = { seat: seat.id, trait: effect.trait };
      return;
    }
    drawDiscardTrait(table, seat, effect.trait);
  }

  function drawDiscardTrait(table, seat, trait) {
    const index = table.enc.discard.map((code) => hasTraitCode(code, trait)).lastIndexOf(true);
    if (index < 0) {
      log(table, '알림 — 조우 버린 더미에 ' + MKH.data.traitName(trait) + ' 카드가 없어요.');
      return;
    }
    const [code] = table.enc.discard.splice(index, 1);
    table.enc.deck.unshift(code);
    autoLog(table, seat.name + ': 조우 버린 더미 맨 위의 ' + MKH.data.traitName(trait) + ' 카드 「' + nameOf(code) + '」를 뽑아요.');
    drawEncounter(table, seat, true);
  }

  function drawAfterTest(table, pending) {
    const seat = pending && table.seats[pending.seat];
    if (seat) {
      drawDiscardTrait(table, seat, pending.trait);
    }
  }

  /* 「올린 카드 하나|모두 특성 적 <영어 특성> 밑 무리로」: 판정을 끝낼 때 올린 카드를 버리지 않고 그 특성 적 밑에 무리 카드로.
     적이 여럿이면 첫 적(알림), 「하나」인데 올린 카드가 여럿이면 처음 올린 카드(알림 — 다른 카드면 손으로). */
  function effectCommittedToSwarm(table, seat, item, effect) {
    if (table.test) {
      table.test.toSwarm = { all: effect.all, trait: effect.trait };
    }
  }

  function swarmTargets(table, seat) {
    const rule = table.test.toSwarm;
    const picked = rule ? (rule.all ? table.test.committed : table.test.committed.slice(0, 1)) : [];
    const insects = picked.length ? table.enemies.filter((enemy) => hasTraitCode(enemy.code, rule.trait)) : [];
    if (picked.length && !insects.length) {
      log(table, '알림 — ' + MKH.data.traitName(rule.trait) + ' 적이 판에 없어 올린 카드는 그대로 버려요.');
    }
    if (!insects.length) {
      return new Map();
    }
    const host = insects[0];
    host.swarm = host.swarm || [];
    log(
      table,
      seat.name +
        ': 올린 카드 ' +
        picked.length +
        '장을 「' +
        nameOf(host.code) +
        '」 밑에 무리 카드로 놓아요.' +
        (insects.length > 1 ? ' ' + MKH.data.traitName(rule.trait) + ' 적이 여럿이라 첫 적에 — 다른 적이면 손으로.' : '') +
        (!rule.all && table.test.committed.length > 1 ? ' 처음 올린 카드로 했어요 — 다른 카드면 손으로.' : ''),
    );
    return new Map(picked.map((handIndex) => [handIndex, host]));
  }

