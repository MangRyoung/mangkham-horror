  /* ── 조각 079999_zzzzzyback.js — 뒷면의 물음을 진행 기록 · 판 상태로 저절로 답하기(구문 「갈림 판단」) ── */
  /* 12-23 09:35 망령 「아직 손으로 하는 것 … 마저 하다」(뒷면): 「기록지에 X 가 있나요?」는 이어 둔 진행이 이미 안다. 기록은 캠페인 안내의 이름(data/story 「칸/이름」)으로
     묻는다(room/judged.js peek). 모르면(진행 없음 · 앞 시나리오를 하나도 적지 않음) undefined — 전처럼 사람에게 묻는다. */
  const RECORD_ASKS = {
    /* 적혀 있으면 맞고, 안 적혀 있으면 앞 기록이 하나라도 있을 때만 「없다」고 안다. */
    flag: ({ state, rows }, ask) => {
      const pairs = ask.keys.map((key) => key.split('/'));
      const known = rows.length && !pairs.some(([sec, id]) => state.unknown(sec, id));
      const has = pairs.filter(([sec, id]) => state.flag(sec, id)).length >= ask.least;
      return has || known ? has : undefined;
    },
    count: ({ state, rows }, ask) => {
      const now = state.count(...ask.key.split('/'));
      return rows.length ? (ask.least ? now >= ask.count : now <= ask.count) : undefined;
    },
    done: ({ rows }, ask) => rows.some((row) => ask.codes.includes(row.code.split('~')[0])),
    supply: ({ state }, ask, table) => {
      const packs = seatList(table).map((seat) => state.supplies('supplies', seat.id));
      return packs.some((pack) => pack.length) ? packs.some((pack) => pack.includes(ask.name)) : undefined;
    },
  };

  /* 견주기의 한쪽: 「기록 칸/이름」은 진행 기록의 수(모르면 undefined), 그 밖은 지금 판에서 센다. */
  function weighed(table, word) {
    if (!word.startsWith('기록 ')) {
      return countOf(table, table.seats[table.order[0]], { code: '' }, word) || 0;
    }
    const seen = MKH.tablejudge && MKH.tablejudge.peek(table);
    return seen && seen.rows.length ? seen.state.count(...word.slice(3).split('/')) : undefined;
  }

  const WEIGHS = { '>': (a, b) => a > b, '>=': (a, b) => a >= b, '=': (a, b) => a === b };

  function weighFits(table, { left, sign, right }) {
    const sides = [left, right].map((word) => weighed(table, word));
    return sides.includes(undefined) ? undefined : WEIGHS[sign](...sides);
  }

  function recordFits(table, ask) {
    const seen = MKH.tablejudge && MKH.tablejudge.peek(table);
    /* 12-24 탐사대원: 이 게임에서 지워진 이름(table.crossed)은 진행이 없어도 안다. */
    const fits = seen || ask.kind === 'person' ? RECORD_ASKS[ask.kind](seen || { rows: [] }, ask, table) : undefined;
    return fits === undefined ? undefined : fits !== Boolean(ask.no);
  }

  /* ── 보급품(잊힌 시대) ── 조사자가 고른 것은 진행의 기록지에 있다. 아무도 적지 않았거나 진행이 없으면 모른다(null). */
  const PACKED = ['비상식량', '약품', '휘발유', '담요', '수통', '나침반', '쌍안경', '분필', '주머니칼', '곡괭이', '밧줄', '횃불', '지도', '팬던트'];
  const HAS_PACKED = new RegExp('(' + PACKED.join('|') + ')[이가을를]? ?(있음|있어|가진)');

  function packsOf(table) {
    const seen = MKH.tablejudge && MKH.tablejudge.peek(table);
    const packs = seen ? table.order.map((id) => [id, packLeft(table, id, seen.state.supplies('supplies', id))]) : [];
    return packs.some(([, pack]) => pack.length) ? Object.fromEntries(packs) : null;
  }

  /* 선택지 글 「여기 누군가 X 있음」은 같은 장소, 「X를 가진 조사자가 있음」은 누구든, 그 밖은 그 조사자. */
  function hasPacked(table, seat, text, packs) {
    const [, name] = HAS_PACKED.exec(text);
    const near = /여기|이 장소/.test(text);
    const anyone = !near && /조사자가 있음/.test(text);
    return seatList(table)
      .filter((one) => one === seat || anyone || (near && one.at === seat.at))
      .some((one) => packs[one.id].includes(name));
  }

  /* 「보급품에 X 있음 | …」 결정: 없으면 그 선택지를 빼고, 있고 그래서 아무 일도 없는 것이면 그것만 남긴다. */
  function packedOptions(table, seat, options) {
    const about = options.filter((option) => HAS_PACKED.test(option.text) && !/아니거나/.test(option.text));
    const packs = about.length ? packsOf(table) : null;
    if (!packs) {
      return options;
    }
    const [free] = about.filter((option) => hasPacked(table, seat, option.text, packs));
    if (!free) {
      return options.filter((option) => !about.includes(option));
    }
    const idle = (option) => (option.effects || []).every((effect) => effect.op === 'ignoreNote');
    const without = options.filter((option) => !about.includes(option));
    return idle(free) || without.every((option) => idle(option) || option.text.includes('없음')) ? [free] : options;
  }

  function packAnswers(table, seat, item, option) {
    autoLog(table, seat.name + ': 「' + nameOf(item.code) + '」 — 보급품을 보고 저절로: ' + option.text.replace(/^무시: /, ''));
    runEffects(table, seat, item, option.effects || []);
    return false;
  }

  NEEDS.needSupply = (table, card, effect, seat) => {
    const packs = packsOf(table);
    return (
      !packs ||
      seatList(table).some((one) => (one === seat || (effect.here && one.at === seat.at)) && packs[one.id].includes(effect.name.replace(/_/g, ' ')))
    );
  };
  NEED_WORDS.needSupply = '보급품에 그 물건이 있어야 해요';

  /* 후퇴한 조사자 가운데: 그 조사자가 있나 · 그 카드를 조종한 채인가 · 그 장소에서인가. */
  const LEFT_BY = {
    '': () => true,
    조사자: (table, seat, codes) => codes.includes(seat.code) || codes.includes(seat.origCode),
    조종: (table, seat, codes) => seat.play.some((item) => codes.includes(item.code)),
    장소: (table, seat, codes) => codes.includes((placeOf(table, seat.at) || {}).code),
  };

  Object.assign(STEP_GUARD_CHECKS, {
    records: (table, step) => step.records.every((ask) => recordFits(table, ask) === true),
    weigh: (table, step) => weighFits(table, step.weigh) === true,
    tagWas: (table, step) => step.tagWas.codes.includes((table.tagWas || {})[step.tagWas.tag]),
    felled: (table, step) => step.felled.includes(table.lastDefeated),
    left: (table, step) =>
      step.left.no !== seatList(table).some((seat) => seat.defeated === 'resign' && LEFT_BY[step.left.by](table, seat, step.left.codes)),
    memo: (table, step) => step.memo.no !== step.memo.texts.every((text) => (table.memos || []).includes(text)),
    moreActs: (table, step) => (step.moreActs === 'yes') === Boolean((table.acts || []).length || table.actBeside),
  });

  /* 판만 보고도 안 맞는 답이면 기록은 몰라도 된다(records · weigh 를 떼고 본다). */
  const unknownWhen = (table, when, code) =>
    stepApplies(table, Object.assign({}, when, { records: undefined, weigh: undefined }), code) &&
    ((when.records || []).some((ask) => recordFits(table, ask) === undefined) || Boolean(when.weigh && weighFits(table, when.weigh) === undefined));

  /* 그 물음에서 지금 고를 수 있는 답들(차례 번호). 모르는 것이 하나라도 있거나 맞는 것이 없으면 모두. */
  function openAnswers(table, code, index) {
    const all = MKH.auto.flipBranches(code)[index].options.map((_, at) => at);
    const whens = MKH.auto.flipJudges(code)[index] || [];
    const judged = whens.filter((when) => when !== '그밖').flat();
    if (!whens.length || judged.some((when) => unknownWhen(table, when, code))) {
      return all;
    }
    const fits = all.filter((at) => Array.isArray(whens[at]) && whens[at].some((when) => stepApplies(table, when, code)));
    const rest = all.filter((at) => whens[at] === '그밖');
    return fits.length ? fits : rest.length ? rest : all;
  }

  /* 뒷면 일을 다 한 뒤: 답이 하나로 정해지는 물음은 탁자가 답한다. */
  function judgeBranches(table, code) {
    if (!autoOn(table) || (table.flipBranch || {}).code !== code) {
      return;
    }
    MKH.auto.flipBranches(code).forEach((branch, index) => {
      const [answer, ...others] = openAnswers(table, code, index);
      if (!others.length && branch.options.length > 1) {
        autoLog(table, '「' + nameOf(code) + '」 뒷면의 물음은 진행 기록과 판을 보고 답했어요: ' + branch.options[answer].label);
        flipBranchRun(table, code, index, answer);
      }
    });
  }

  /* ── 뒷면의 남은 일 ── */
  TAILED_COUNTS.unshift(
    [
      /^남은 체력 (\S+)$/,
      (table, seat, found) =>
        Math.max(0, ...table.enemies.filter((enemy) => found[1].split('|').includes(enemy.code)).map((enemy) => healthLeft(table, enemy))),
    ],
    [
      /^적 (\S+) 붙은 특성 (\S+)$/,
      (table, seat, found) =>
        table.enemies
          .filter((enemy) => enemy.code === found[1])
          .flatMap((enemy) => (enemy.attached || []).filter((one) => hasTraitCode(one.code, found[2]))).length,
    ],
  );

  function effectRecordX(table, seat, item, effect) {
    const seen = MKH.tablejudge && MKH.tablejudge.peek(table);
    const [sec, id] = effect.key.split('/');
    if (!seen || (id && !seen.state.flag(sec, id))) {
      runEffects(table, seat, item, [effect.ask]);
      return;
    }
    const value = seen.state.count(sec, id);
    log(table, '기록지 — ' + effect.ask.what + ' ' + value + '.');
    runEffects(table, seat, item, value ? withX(effect.ask.text, value) : []);
  }

  function effectFoeToPile(table, seat, item, effect) {
    const enemy = targetEnemy(table);
    if (enemy) {
      const { code } = enemy;
      liftFoe(table, enemy);
      ontoPile(table, seat, code, effect);
    }
  }

  function effectFoeWounds(table, seat, item, effect) {
    table.enemies
      .filter((enemy) => effect.codes.includes(enemy.code))
      .forEach((enemy) => {
        enemy.damage = effect.count;
        log(table, '「' + nameOf(enemy.code) + '」에 피해 ' + effect.count + '을(를) 놓았어요.');
      });
  }

  Object.assign(CARD_EFFECTS, { recordX: effectRecordX, foeToPile: effectFoeToPile, foeWounds: effectFoeWounds });
