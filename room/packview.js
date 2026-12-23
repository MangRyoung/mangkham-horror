/* 탐험 물자(잊힌 시대) 화면: 배낭 꾸리기 · 비상식량 나누기 · 약품 먹이기 · 휘발유 · 탁자의 「배낭」 창. 셈은 js/guidepacks.js, 그림은 js/supplies.js.
   12-23 16:55 망령 「이것들은 ui 도 그렇고 개별적으로 신경 많이 써야 된다」: 조사자마다 가죽 배낭 하나, 아래에 물자 진열대 하나 — 배낭을 고르고 물자를 누르면 담긴다.
   어느 배낭을 채우는지는 이 화면에서만 기억한다(여럿이 저마다 제 배낭을 꾸린다). */
MKH.packview = (function () {
  const { escape } = MKH.text;
  const { icon, grouped, itemHtml, timesHtml } = MKH.supplies;
  const view = () => MKH.tableview;
  const press = (path, to, label, more) => MKH.tablestory.pressHtml(path, to, label, more);
  let chosen = '';

  function choose(id) {
    chosen = id;
  }

  /* 채울 배낭: 누른 것 → 내 자리 → 점수가 남은 첫 사람. */
  function activeRow(rows) {
    const mine = MKH.host.seatId();
    return rows.find((row) => row.id === chosen) || rows.find((row) => row.id === mine) || rows.find((row) => row.left > 0) || rows[0];
  }

  const faceOf = (ctx, id) => view().faceHtml(Object.assign({ name: ctx.seatName(id), portrait: '' }, ctx.table.seats[id]), 'tiny');

  /* 놋쇠 단추 = 물자 점수. 남은 만큼 빛난다. */
  function studsHtml(left, points) {
    const studs = Array.from({ length: points }, (_, at) => `<i${at < left ? ' class="on"' : ''}></i>`);
    return `<span class="studs" role="img" aria-label="남은 물자 점수 ${left} / ${points}">${studs.join('')}</span>`;
  }

  /* ── 배낭 꾸리기 ── */
  function packHtml(node, ctx, row, on) {
    const bought = node.goods.filter((good) => row.own[good.id]);
    const items = bought.map((good) =>
      press([node.key, row.id, good.id], row.own[good.id] - 1, `${icon(good.name)}<b>${escape(good.name)}</b>${timesHtml(row.own[good.id])}`, {
        kind: 'supitem',
        title: '누르면 도로 꺼내요',
      }),
    );
    const had = grouped(row.had).map((item) => itemHtml(item).replace('class="supitem"', 'class="supitem had" title="전부터 배낭에 있던 것"'));
    const all = had.concat(items);
    return (
      `<article class="pack${on ? ' on' : ''}"><button class="packflap" data-do="packPick" data-id="${escape(row.id)}" aria-pressed="${on}">` +
      `${faceOf(ctx, row.id)}<b>${escape(ctx.seatName(row.id))}</b><small>${row.left}점<span class="leftword"> 남음</span></small>${studsHtml(row.left, row.points)}</button>` +
      `<div class="packin">${all.join('') || '<small class="packnone">아직 비었어요</small>'}</div></article>`
    );
  }

  function goodHtml(node, ctx, row, good) {
    const n = row.own[good.id] || 0;
    const had = row.had.filter((name) => name.startsWith(good.name)).length;
    const once = !good.multiple && n > 0;
    const short = !once && good.cost > row.left;
    const owners = node.rows.filter((one) => one.own[good.id] || one.had.some((name) => name.startsWith(good.name)));
    const who = owners.length ? `<span class="goodwho">${owners.map((one) => faceOf(ctx, one.id)).join('')}</span>` : '';
    const mark = n ? `<em>${good.multiple ? '×' + n : '담음'}</em>` : had ? `<em class="had">있음${had > 1 ? ' ×' + had : ''}</em>` : '';
    const label =
      `${icon(good.name)}<b>${escape(good.name)}</b><span class="goodcost" aria-label="값 ${good.cost}점">${'<i></i>'.repeat(good.cost)}</span>${mark}` +
      `<small>${escape(String(good.description || '').replace(/<[^>]+>/g, ''))}</small>${who}`;
    return press([node.key, row.id, good.id], once ? 0 : n + 1, label, { kind: 'good', on: n > 0, disabled: short });
  }

  function shopHtml(node, ctx) {
    const row = activeRow(node.rows);
    const packs = node.rows.map((one) => packHtml(node, ctx, one, one === row));
    const goods = node.goods.map((good) => goodHtml(node, ctx, row, good));
    return (
      `<section class="packroom"><div class="packs" data-n="${node.rows.length}">${packs.join('')}</div>` +
      `<div class="shelf"><header>${faceOf(ctx, row.id)}<b>${escape(ctx.seatName(row.id))}<span class="goingin">의 배낭에 담기</span></b>${studsHtml(row.left, row.points)}<small>${row.left} / ${row.points}점</small></header>` +
      `<div class="goods">${goods.join('')}</div></div></section>`
    );
  }

  /* ── 쓰기 ── */
  const useHead = (name, words) => `<header>${icon(name)}<b>${escape(name)}</b><small>${words}</small></header>`;

  /* 누구 배낭에서 나왔나 — 제 것이면 말하지 않는다. */
  const fromWord = (ctx, row) => (row.from && row.from !== row.id ? `${escape(ctx.seatName(row.from))}의 것` : '');

  function mealHtml(node, ctx) {
    const picked = node.rows.filter((row) => row.hungry).map((row) => row.id);
    const full = picked.length >= node.short;
    const tiles = node.rows.map((row) => {
      const label = `${faceOf(ctx, row.id)}<b>${escape(ctx.seatName(row.id))}</b>`;
      if (!node.short) {
        return `<span class="eater">${label}${icon(node.name)}<small>${fromWord(ctx, row) || '먹었어요'}</small></span>`;
      }
      if (!node.total) {
        return `<span class="eater hungry">${label}<small>굶어요</small></span>`;
      }
      const next = row.hungry ? picked.filter((id) => id !== row.id) : picked.concat(row.id);
      const words = row.hungry ? '굶어요' : node.done ? fromWord(ctx, row) || '먹었어요' : '굶기';
      return press([node.key], next, `${label}${row.hungry || !node.done ? '' : icon(node.name)}<small>${words}</small>`, {
        kind: 'eater' + (row.hungry ? ' hungry' : ''),
        disabled: !row.hungry && full,
      });
    });
    const words = !node.total
      ? '하나도 없어 모두 굶어요'
      : node.short
        ? `${node.short}개가 모자라요 — ${node.done ? '굶은 조사자를 다시 누르면 바꿀 수 있어요' : `굶을 조사자를 ${node.short}명 눌러 주세요`}`
        : `${node.rows.length}개를 나눠 먹었어요 · 남은 것 ${node.left}`;
    return `<section class="supuse${node.short && !node.done ? ' ask' : ''}">${useHead(node.name, words)}<div class="eaters">${tiles.join('')}</div></section>`;
  }

  function doseHtml(node, ctx) {
    if (!node.total) {
      return `<section class="supuse none">${useHead(node.name, '가진 조사자가 없어요')}</section>`;
    }
    const tiles = node.rows.map((row) => {
      const sick = row.sick ? `중독${row.sick > 1 ? ' ' + row.sick + '장' : ''}` : '중독 없음';
      const give = press(
        [node.key, row.id],
        row.n + 1,
        `${faceOf(ctx, row.id)}<b>${escape(ctx.seatName(row.id))}</b><small>${row.n ? `약품 ${row.n}개` : sick}</small>`,
        {
          kind: 'eater' + (row.sick ? ' sick' : ' well') + (row.n ? ' given' : ''),
          disabled: !node.left,
          title: '약품 하나로 「중독」 한 장을 덱에서 빼요',
        },
      );
      return `<span class="doser">${give}${row.n ? press([node.key, row.id], row.n - 1, '거두기', { kind: 'ghost mini' }) : ''}</span>`;
    });
    return `<section class="supuse">${useHead(node.name, `남은 것 ${node.left} — 먹일 조사자를 눌러요(안 써도 돼요)`)}<div class="eaters">${tiles.join('')}</div></section>`;
  }

  function spentHtml(node, ctx) {
    const words = node.from.length
      ? `${node.from.map((id) => escape(ctx.seatName(id))).join(' · ')}의 것을 썼어요 · 남은 것 ${node.left}`
      : '가진 조사자가 없어요';
    return `<section class="supuse${node.from.length ? '' : ' none'}">${useHead(node.name, words)}</section>`;
  }

  /* 「담요를 가졌나」 — 기록지에서 읽은 알약. 다르면 눌러 뒤집는다. */
  function factHtml(fact, ctx) {
    return press(
      [fact.key],
      !fact.on,
      `${faceOf(ctx, fact.seat)}${escape(ctx.seatName(fact.seat))} ${icon(fact.text)}<b>${escape(fact.text)} ${fact.on ? '있음' : '없음'}</b>`,
      {
        on: fact.on,
        kind: 'stfact supfact',
        title: '기록지에서 읽었어요. 다르면 눌러서 바꿔 주세요.',
      },
    );
  }

  /* ── 탁자의 「배낭」 창 ── 누가 무엇을 가졌는지 한눈에. packs = { 자리: [이름 …] } (room/state 의 packsOf). */
  function bagsHtml(table, packs) {
    const ctx = MKH.tablestory.wordsOf(table);
    const rows = table.order.map((id) => {
      const items = grouped(packs[id] || []).map(itemHtml);
      return (
        `<article class="pack"><div class="packflap">${faceOf(ctx, id)}<b>${escape(ctx.seatName(id))}</b><small>${(packs[id] || []).length}개</small></div>` +
        `<div class="packin">${items.join('') || '<small class="packnone">비었어요</small>'}</div></article>`
      );
    });
    return `<section class="packroom"><div class="packs" data-n="${rows.length}">${rows.join('')}</div></section>`;
  }

  return { choose, shopHtml, mealHtml, doseHtml, spentHtml, factHtml, bagsHtml };
})();
