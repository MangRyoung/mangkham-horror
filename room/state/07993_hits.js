  /* ── 조각 07993_hits.js — 받은 묶음: 공격마다 따로 나누는 피해 · 공포(미스캐토닉 고고학 기금 · 혼령 방패) ── */
  /* 12-24 01:40 망령 「한 번에 여러 원천에 피해를 동시에 받을 때 … 각 공격 별로 피해/공포를 나누기」 · 「고르려면 나누기 창을 건드리는 게 맞음」:
     조사자가 받은 피해 · 공포를 받은 덩어리마다 seat.hits 에 적는다([{ id, code, damage, horror, left: { damage, horror }, moved: [{ uid, kind }], shielded: [] }]).
     적의 공격은 공격마다 하나(enemyHits → noteHit), 그 밖에 한 조작에서 받은 것은 묶음 하나(hitsSweep). 피해 나누기 창은 묶음을 골라 그 묶음의 것만 옮긴다.
     새 묶음이 생기거나 단계가 바뀌면 옛 묶음은 치운다(settleHits). 조사자 카드에 붙은 혼령 방패는 창을 닫을 때 · 묶음을 치울 때 남은 것에 건다. */
  const HIT_KINDS = ['damage', 'horror'];
  const FUND_RULE = /^받을 때마다 특성 자산에 1까지 (\S+)$/;
  const SHIELD_RULE = '붙은 카드 받을 때 1 취소';

  /* 12-28: 12-24 전에 저장한 탁자는 이 칸에 「성공한 공격 수」({ round, count } — 지금은 seat.fightWins)가 남아 있을 수 있다 — 목록이 아니면 없는 것으로. */
  function hitsOf(seat) {
    return Array.isArray(seat.hits) ? seat.hits : [];
  }

  function noteHit(table, seat, code, damage, horror, enemy = '') {
    if (damage + horror <= 0) {
      return;
    }
    table.hitN = (table.hitN || 0) + 1;
    const hit = { id: 'h' + table.hitN, code, damage, horror, left: { damage, horror }, moved: [], shielded: [], stamp: soakStamp(table), enemy };
    seat.hits = hitsOf(seat).concat(hit);
  }

  /* 묶음에 남은 것은 조사자에게 실제로 남은 것을 넘지 않는다(공격 취소 · 치유로 줄었으면 뒤 묶음부터 덜어 낸다). */
  function trimHits(seat) {
    HIT_KINDS.forEach((kind) => {
      let over = hitsOf(seat).reduce((sum, hit) => sum + hit.left[kind], 0) - Math.max(0, seat[kind]);
      hitsOf(seat)
        .slice()
        .reverse()
        .forEach((hit) => {
          const cut = Math.max(0, Math.min(over, hit.left[kind]));
          hit.left[kind] -= cut;
          over -= cut;
        });
    });
  }

  /* 조작 끝: 이번 조작에서 공격 말고 받은 것을 묶음 하나로 적고, 새 묶음이 생겼으면 옛 묶음을 치운다. 나누기 창에서 옮긴 조작은 새로 받은 것이 아니다. */
  function hitsSweep(before, after) {
    const moved = after.soakMoved;
    delete after.soakMoved;
    seatList(after).forEach((seat) => {
      const was = before.seats[seat.id];
      if (!was || moved) {
        return;
      }
      const known = new Set(hitsOf(was).map((hit) => hit.id));
      const isNew = (hit) => !known.has(hit.id);
      const fresh = hitsOf(seat).filter(isNew);
      const rest = HIT_KINDS.map((kind) => Math.max(0, seat[kind] - was[kind] - fresh.reduce((sum, hit) => sum + hit[kind], 0)));
      /* seat.dealt = 카드가 이미 자산까지 나눈 몫, seat.byHand = 사람이 − + 로 고친 것 — 둘 다 나눌 묶음이 아니다. */
      if ((seat.dealt || 0) === (was.dealt || 0) && (seat.byHand || 0) === (was.byHand || 0)) {
        noteHit(after, seat, '', rest[0], rest[1]);
      }
      const arrived = hitsOf(seat).some(isNew);
      const stale = hitsOf(seat).filter((hit) => !isNew(hit) && (arrived || hit.stamp !== soakStamp(after)));
      settleHits(after, seat, stale);
      trimHits(seat);
      autoShield(after, seat);
    });
    delete after.soakMoved;
  }

  /* 피해 나누기 창을 닫을 때: 조사자 카드의 방패가 아직 안 건 묶음에 건다. 묶음은 그대로 둔다(다시 열어도 같은 묶음 — 새 묶음이 오거나 단계가 바뀌면 치운다). */
  function hitsEnd(table) {
    seatList(table).forEach((seat) => hitsOf(seat).forEach((hit) => seatShieldSettles(table, seat, hit)));
  }

  function shieldWaits(table) {
    return seatList(table).some((seat) => hitsOf(seat).some((hit) => seatShieldKinds(table, seat, hit.id).length > 0));
  }

  function settleHits(table, seat, hits) {
    hits.forEach((hit) => seatShieldSettles(table, seat, hit));
    seat.hits = hitsOf(seat).filter((hit) => !hits.includes(hit));
    if (!seat.hits.length) {
      delete seat.hits;
    }
  }

  /* 지금 나누는 묶음: 고른 것(남은 것이 있을 때), 아니면 남은 것이 있는 첫 묶음. */
  function activeHit(seat, hitId) {
    const open = hitsOf(seat).filter((hit) => hit.left.damage + hit.left.horror > 0);
    return open.find((hit) => hit.id === hitId) || open[0] || null;
  }

  function hitName(hit) {
    return hit.code ? '「' + nameOf(hit.code) + '」의 공격' : '그 밖에 받은 것';
  }

  /* ── 미스캐토닉 고고학 기금(60232) 「카드 규칙: 받을 때마다 특성 자산에 1까지 Miskatonic」: 묶음 하나에서 그 특성 자산들이 받는 것은 합쳐 1까지. ── */
  function fundTraits(table, seat) {
    return autoOn(table) ? seat.play.flatMap((item) => MKH.auto.cardRulesLike(item.code, FUND_RULE).map((found) => ({ item, trait: found[1] }))) : [];
  }

  function fundBar(table, seat, item, hit) {
    return fundTraits(table, seat).find(
      ({ trait }) =>
        hasTraitCode(item.code, trait) &&
        hit.moved.some((one) => {
          const other = soakItemOf(table, seat, one.uid);
          return other && hasTraitCode(other.code, trait);
        }),
    );
  }

  /* 그 자산이 지금 묶음의 것을 못 받는 까닭(받을 수 있으면 빈 글). 묶음이 없으면(옛 피해) 전처럼 막지 않는다. */
  function soakWhyNot(table, seat, item, kind, hitId) {
    const hit = activeHit(seat, hitId);
    if (!hit) {
      return hitsOf(seat).length ? '받은 묶음을 다 나눴어요.' : '';
    }
    if (hit.left[kind] <= 0) {
      return '이 묶음에는 남은 ' + TAKE_WORDS[kind] + '이(가) 없어요.';
    }
    const fund = fundBar(table, seat, item, hit);
    return fund ? '「' + nameOf(fund.item.code) + '」 — 받을 때마다 미스캐토닉 자산에는 합쳐 1까지만 맡겨요.' : '';
  }

  /* 자산으로 하나 옮길 때(by 1) · 되돌릴 때(by -1)의 묶음 장부. 옮기는 대신 방패가 취소했으면 true. */
  function hitMoves(table, seat, item, kind, by, hitId) {
    table.soakMoved = true;
    if (by < 0) {
      const hits = hitsOf(seat).slice().reverse();
      const from =
        hits.find((hit) => hit.id === hitId && hit.moved.some((one) => one.uid === item.uid && one.kind === kind)) ||
        hits.find((hit) => hit.moved.some((one) => one.uid === item.uid && one.kind === kind));
      if (from) {
        from.moved.splice(
          from.moved.findIndex((one) => one.uid === item.uid && one.kind === kind),
          1,
        );
        from.left[kind] += 1;
      }
      return false;
    }
    const hit = activeHit(seat, hitId);
    if (!hit) {
      return false;
    }
    hit.left[kind] -= 1;
    hit.moved.push({ uid: item.uid, kind });
    const shield = shieldOnAsset(table, item);
    if (!shield || hit.shielded.includes(item.uid)) {
      return false;
    }
    hit.shielded.push(item.uid);
    seat[kind] -= 1;
    shieldSpends(table, shield, '「' + nameOf(item.code) + '」이(가) 받을 ' + TAKE_WORDS[kind] + ' 1을(를) 취소했어요.');
    return true;
  }

  /* ── 혼령 방패(11071) 「카드 규칙: 붙은 카드 받을 때 1 취소」: 붙은 카드가 피해 · 공포를 받을 때마다 1 을 취소하고, 방패 주인은 자기 자산의 충전 1 을 던다(못 덜면 방패를 버림). ── */
  /* 12-24 01:40 망령 「조사자 카드에도 붙일 수 있는 게 맞음」: 자산에 붙으면 그 자산의 attached, 조사자 카드에 붙으면 그 조사자 플레이 영역의 카드(item.onSeat — 주인은 item.home). */
  function shieldOnAsset(table, item) {
    const index = autoOn(table) ? (item.attached || []).findIndex((card) => MKH.auto.hasCardRule(card.code, SHIELD_RULE)) : -1;
    const owner = seatList(table).find((seat) => seat.play.includes(item));
    return index >= 0 && owner
      ? { code: item.attached[index].code, owner: table.seats[item.attached[index].owner] || owner, target: owner.id + ':' + item.uid, host: item }
      : null;
  }

  function shieldOnSeat(table, seat) {
    const item = autoOn(table) && seat.play.find((one) => one.onSeat && MKH.auto.hasCardRule(one.code, SHIELD_RULE));
    return item ? { code: item.code, owner: table.seats[item.home] || seat, seat, item } : null;
  }

  function chargedAssets(seat) {
    return seat.play.filter((asset) => (asset.tokens || 0) > 0 && MKH.auto.usesLabel(asset.code) === '충전');
  }

  function dropShield(table, shield) {
    if (shield.host) {
      const index = (shield.host.attached || []).findIndex((card) => card.code === shield.code);
      detachCard(table, shield.target, index, false);
    } else {
      leaveZone(table, shield.seat, 'play', shield.item.uid, false);
    }
  }

  function shieldSpends(table, shield, did) {
    const owner = shield.owner;
    const assets = chargedAssets(owner);
    autoLog(table, '「' + nameOf(shield.code) + '」 — ' + did);
    if (!assets.length) {
      autoLog(table, '「' + nameOf(shield.code) + '」 — ' + owner.name + '에게 충전이 놓인 자산이 없어 버려요.');
      dropShield(table, shield);
      return;
    }
    const options = assets.map((asset) => ({
      text: '「' + nameOf(asset.code) + '」 — 충전 1 덜기 (지금 ' + asset.tokens + ')',
      tile: { card: asset.code, owner: owner.id },
      effects: [{ op: 'assetTokensAt', uid: asset.uid, how: '더하기', by: -1 }],
    }));
    askOne(table, owner, { code: shield.code }, options, '');
  }

  /* 조사자 카드에 붙은 방패: 그 묶음에서 조사자에게 남은 것 1 을 취소한다(묶음마다 한 번). kind 를 안 주면 남은 종류가 하나일 때만 저절로, 둘이면 묻는다. */
  function seatShieldCancels(table, seat, hit, kind) {
    const shield = shieldOnSeat(table, seat);
    if (!shield || hit.shielded.includes('seat') || hit.left[kind] <= 0 || seat[kind] <= 0) {
      return;
    }
    hit.shielded.push('seat');
    hit.left[kind] -= 1;
    seat[kind] -= 1;
    table.soakMoved = true;
    shieldSpends(table, shield, seat.name + '이(가) 받을 ' + TAKE_WORDS[kind] + ' 1을(를) 취소했어요.');
  }

  function seatShieldSettles(table, seat, hit) {
    const kinds = HIT_KINDS.filter((kind) => hit.left[kind] > 0 && seat[kind] > 0);
    const shield = shieldOnSeat(table, seat);
    if (!shield || hit.shielded.includes('seat') || !kinds.length) {
      return;
    }
    if (kinds.length === 1) {
      seatShieldCancels(table, seat, hit, kinds[0]);
      return;
    }
    hit.shielded.push('seat');
    const options = kinds.map((kind) => ({
      text: '「' + nameOf(shield.code) + '」 — ' + TAKE_WORDS[kind] + ' 1 취소',
      effects: [{ op: 'shieldCancel', kind }],
    }));
    askOne(table, seat, { code: shield.code, uid: shield.item.uid }, options, '');
  }

  function effectShieldCancel(table, seat, item, effect) {
    const shield = shieldOnSeat(table, seat);
    if (shield && seat[effect.kind] > 0) {
      seat[effect.kind] -= 1;
      shieldSpends(table, shield, seat.name + '이(가) 받을 ' + TAKE_WORDS[effect.kind] + ' 1을(를) 취소했어요.');
    }
  }

  /* 대신 받을 자산이 없으면 나누기 창을 열 일이 없다 — 방패가 바로 건다. */
  function autoShield(table, seat) {
    if (shieldOnSeat(table, seat) && !soakItems(seat, table).length) {
      hitsOf(seat).forEach((hit) => seatShieldSettles(table, seat, hit));
    }
  }

  /* 나누기 창의 방패 단추(조사자 카드에 붙은 방패 — 지금 묶음에서 취소할 수 있는 종류들). */
  function seatShieldKinds(table, seat, hitId) {
    const hit = activeHit(seat, hitId);
    const shield = shieldOnSeat(table, seat);
    return shield && hit && !hit.shielded.includes('seat') ? HIT_KINDS.filter((kind) => hit.left[kind] > 0 && seat[kind] > 0) : [];
  }

  function shieldCancel(table, seat, hitId, kind) {
    const hit = activeHit(seat, hitId);
    if (hit) {
      seatShieldCancels(table, seat, hit, kind);
    }
  }

  /* 나누기 창을 열 까닭이 있나: 대신 받을 자산이 있거나, 조사자 카드의 방패가 고를 것을 남겼다. */
  function soakOpens(table, seat) {
    return soakItems(seat, table).length > 0 || hitsOf(seat).some((hit) => seatShieldKinds(table, seat, hit.id).length > 0);
  }

  /* 조사자 카드에 붙이며 낸다(「부착: 체력 카드」의 조사자 쪽 — 그 조사자 플레이 영역에 놓고 주인을 적어 둔다). */
  function playOntoSeat(table, seat, handIndex, pay, hostSeat) {
    if (!hostSeat || playBarred(table, seat, seat.hand[handIndex])) {
      return;
    }
    const [code] = seat.hand.splice(handIndex, 1);
    seat.resources = Math.max(0, seat.resources - pay);
    noteSpent(table, seat, pay);
    spendAction(seat, !isFast(MKH.data.card(code) || {}));
    const item = lendItem(Object.assign(playItem(table, code), { onSeat: true, tag: '조사자 카드에 붙음' }), seat, hostSeat);
    hostSeat.play.push(item);
    moveLog(
      table,
      seat.name + ': 「' + nameOf(code) + '」을(를) ' + hostSeat.name + '의 조사자 카드에 붙였어요' + (pay ? '(자원 ' + pay + ').' : '.'),
      code,
      {
        seat,
      },
    );
  }

  /* 「부착: 체력 카드」의 후보: 내 장소의 체력 · 정신력이 있는 자산과 조사자 카드. */
  function healthHosts(table, seat, hasRoom) {
    const here = seatList(table).filter((other) => other.id === seat.id || (seat.at && other.at === seat.at));
    const assets = here.flatMap((other) =>
      other.play
        .filter((item) => !item.onSeat && hasRoom(item) && HIT_KINDS.some((kind) => soakLimit(item, kind) > 0))
        .map((item) => ({ id: other.id + ':' + item.uid, card: item.code, owner: other.id })),
    );
    return here.map((other) => ({ id: 'seat:' + other.id, who: other.id, does: '조사자 카드에 붙이기' })).concat(assets);
  }

  Object.assign(CARD_EFFECTS, { shieldCancel: effectShieldCancel });
