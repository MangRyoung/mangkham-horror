  /* ── 조각 079999_zdecks.js — 묶인 행동 · 이계의 고서 · 만능으로 올리기 · 붙은 카드의 단추(구문 01_effects_world_zdecks) ── */
  /* 12-22 10:50 망령 「차례대로 전부」(조사자 카드 다시 훑기): 「추가 행동은 이동에만」은 남은 행동에 더하고 seat.grants 에 무엇에만인지 적는다 — 그 일을 하면 하나 지우고,
     남은 행동이 묶인 것보다 적어지면 알린다(막지는 않는다). 딱지를 누르면 손으로 지운다. */
  function grantActs(table, seat, code, effect) {
    seat.actions += effect.count;
    addGrant(seat, code, effect);
    log(table, seat.name + ': 「' + nameOf(code) + '」 — ' + grantName(effect) + '에만 쓰는 행동 +' + effect.count + '.');
  }

  function addGrant(seat, code, rule) {
    seat.grants = (seat.grants || []).concat({
      code: rule.self ? code : '',
      acts: rule.acts,
      traits: rule.traits,
      name: grantName(rule),
      left: rule.count,
    });
  }

  function grantName(rule) {
    return rule.self ? '이 카드' : rule.traits.length ? rule.traits.join(' · ') + ' 카드' : rule.acts.join(' · ');
  }

  function grantFits(grant, act, code) {
    return grant.acts.includes(act) || Boolean(code && (grant.code === code || grant.traits.some((trait) => hasTraitCode(code, trait))));
  }

  /* 행동을 쓴 자리에서 부른다(act = 「이동」 …, code = 능력을 쓴 카드). */
  function useGrant(table, seat, act, code = '') {
    const list = seat.grants || [];
    const hit = list.find((grant) => grantFits(grant, act, code));
    if (hit) {
      hit.left -= 1;
      if (hit.mixed) {
        spendMixed(table, seat, hit, act);
      }
      seat.grants = list.filter((grant) => grant.left > 0 && !(grant.mixed && !grant.acts.length));
      return;
    }
    const kept = list.reduce((sum, grant) => sum + grant.left, 0);
    if (kept > seat.actions) {
      log(table, '알림 — ' + seat.name + ': 남아 있던 행동은 ' + list.map((grant) => grant.name).join(' · ') + '에만 쓸 수 있는 것이었어요.');
    }
  }

  function dropGrant(table, seat, index) {
    const [gone] = (seat.grants || []).splice(index, 1);
    if (gone) {
      seat.actions = Math.max(0, seat.actions - gone.left);
      log(table, seat.name + ': ' + gone.name + '에만 쓰는 행동 ' + gone.left + '을(를) 지웠어요.');
    }
  }

  /* 차례마다 얻는 묶인 행동(「행동 묶음: +1 이동」 — 탐사 일지 · 주디스 파크 …): 행동을 채울 때 함께. */
  function renewGrants(seat) {
    seat.grants = [];
    seatCodes(seat).forEach((code) => MKH.auto.turnGrants(code).forEach((rule) => addGrant(seat, code, rule)));
    return seat.grants.reduce((sum, grant) => sum + grant.left, 0);
  }

  /* ── 이계의 고서: 조우 덱 위 카드와 같은 카드를 판에서 ── */
  function effectTwinPurge(table, seat, item, effect) {
    const seen = table.enc.deck.slice(0, effect.count);
    const names = new Set(seen.filter((code) => !(effect.notElite && hasTraitCode(code, 'Elite'))).map(nameOf));
    const options = purgeTargets(table)
      .filter((one) => names.has(nameOf(one.code)))
      .map((one) => ({
        text: '「' + nameOf(one.code) + '」 — ' + one.where,
        tile: { card: one.code },
        effects: [Object.assign({ op: 'purgeAt' }, one.ref)],
      }));
    shuffle(table.enc.deck);
    log(
      table,
      '「' +
        nameOf(item.code) +
        '」: 조우 덱 위 ' +
        seen.length +
        '장을 보고 섞었어요 — ' +
        seen.map((code) => '「' + nameOf(code) + '」').join(' · ') +
        '.',
    );
    askOne(table, seat, item, options, '본 카드와 같은 카드가 판에 없어요.');
  }

  function purgeTargets(table) {
    const foes = table.enemies.map((enemy) => ({
      code: enemy.code,
      where: nameOf((placeOf(table, enemy.at) || {}).code) || '판',
      ref: { foe: enemy.uid },
    }));
    const held = seatList(table).flatMap((owner) =>
      owner.threat.map((card) => ({ code: card.code, where: owner.name + '의 위협 영역', ref: { owner: owner.id, uid: card.uid } })),
    );
    const laid = table.places.flatMap((place) =>
      (place.attach || []).map((card) => ({
        code: card.code || card,
        where: nameOf(place.code),
        ref: { place: place.uid, code: card.code || card },
      })),
    );
    return foes.concat(held, laid);
  }

  function effectPurgeAt(table, seat, item, effect) {
    if (effect.foe) {
      discardEnemy(table, effect.foe);
    } else if (effect.owner) {
      leaveZone(table, table.seats[effect.owner], 'threat', effect.uid, false);
    } else {
      const place = placeOf(table, effect.place);
      const at = place ? (place.attach || []).findIndex((card) => (card.code || card) === effect.code) : -1;
      if (at >= 0) {
        moveAttached(table, place, at, 'discard');
      }
    }
  }

  /* ── 결의 진작: 손 카드 한 장을 이 판정에, 아이콘은 모두 만능 ── */
  const ALL_ICONS = ['willpower', 'intellect', 'combat', 'agility', 'wild'];

  function effectCommitWild(table, seat, item) {
    const options = table.test
      ? handOptions(
          seat,
          item,
          (code) => !isWeakness(code),
          (code) => [{ op: 'commitWildAt', code }],
        )
      : [];
    askOne(table, seat, item, options, table.test ? '올릴 손 카드가 없어요.' : '판정 중에 써 주세요.');
  }

  function effectCommitWildAt(table, seat, item, effect) {
    const at = seat.hand.indexOf(effect.code);
    const test = table.test;
    if (at < 0 || !test) {
      return;
    }
    const card = MKH.data.card(effect.code) || {};
    const total = ALL_ICONS.reduce((sum, skill) => sum + (card['skill_' + skill] || 0), 0);
    const more = total - iconsOf(effect.code, test.skill);
    if (test.seat === seat.id) {
      test.committed = test.committed.concat(at);
    } else {
      seat.hand.splice(at, 1);
      test.assist = (test.assist || []).concat([{ seat: seat.id, code: effect.code }]);
    }
    test.mod += more;
    log(table, seat.name + ': 「' + nameOf(effect.code) + '」을(를) 올렸어요 — 아이콘 ' + total + '개를 모두 만능으로(보정 +' + more + ').');
    commitNowEffects(table, seat, effect.code);
  }

  /* ── 다른 카드에 붙은 카드의 단추(섬세한 조정 · 무기 마법 부여 · 구슬리기): 그 카드의 소진 · 토큰은 붙은 칸에 적힌다. ── */
  function attachedOn(host, index) {
    const card = (host.attached || [])[index];
    return card ? Object.assign(card, { host: host.uid }) : null;
  }

  /* 이 조사자의 자산과 판의 적에 붙은, 이 조사자가 주인인 카드들 — 판정 띠의 단추 후보. */
  function attachedSources(table, seat) {
    const on = (host, target) =>
      (host.attached || [])
        .map((card, index) => ({ card, index }))
        .filter(({ card }) => !card.hidden && MKH.auto.buttons(card.code).length)
        .map(({ card, index }) => Object.assign({}, card, { host: host.uid, id: 'on:' + target + ':' + index, owner: seat }));
    const foe = table.test && table.enemies.find((enemy) => enemy.uid === table.test.target);
    return seat.play.flatMap((item) => on(item, seat.id + ':' + item.uid)).concat(foe ? on(foe, 'enemy:' + foe.uid) : []);
  }

  Object.assign(CARD_EFFECTS, {
    grantActs: (table, seat, item, effect) => grantActs(table, seat, item.code, effect),
    farFight: (table, seat, item, effect) => {
      seat.farFight = effect.calm ? '보복 없이' : true;
      seat.farPlain = Boolean(effect.notElite);
      log(table, seat.name + ': 「' + nameOf(item.code) + '」 — 다음 전투는 이어진 장소의 적도 고를 수 있어요.');
    },
    twinPurge: effectTwinPurge,
    purgeAt: effectPurgeAt,
    commitWild: effectCommitWild,
    commitWildAt: effectCommitWildAt,
  });
