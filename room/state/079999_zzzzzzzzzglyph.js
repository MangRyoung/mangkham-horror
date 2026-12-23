  /* ── 조각 079999_zzzzzzzzzglyph.js — 가라앉은 도시의 외계 상형문자(구문 js/auto 01_effects_world_zzzzzzglyph) ── */
  /* 12-23 망령 「손으로 남은거 못해본 것 다 해봐」. 푼 수는 시나리오 수치 칸 「해독한 상형문자」(판에서 보이고 손으로도 고친다), 푼 글은 table.glyphs { old: 기록지에 있던 것, now: 이번에 푼 것 }.
     이번에 푼 것은 끝내기 창이 기록지의 「외계 상형문자」 칸(glyphs)에 적는다 — 뒤 시나리오의 「10개 이상 번역했다면」이 그 칸을 센다. */
  const GLYPH_SECTION = 'glyphs';
  const GLYPH_COUNT = '해독한_상형문자';

  const glyphBook = (table) => table.glyphs || { old: [], now: [] };
  const glyphCount = (table) => (counterOf(table, GLYPH_COUNT) || { value: 0 }).value;

  /* 준비 때(기록지를 볼 수 있을 때) 지금까지 푼 것을 이어받는다. */
  function stepGlyphCarry(table) {
    const old = ((table.noted || {})[GLYPH_SECTION] || []).filter((line) => !line.out).map((line) => line.text.trim());
    table.glyphs = { old, now: [] };
    table.counters = (table.counters || []).concat({ name: GLYPH_COUNT, value: old.length });
  }

  function effectGlyphFound(table, seat, item, effect) {
    const known = glyphBook(table);
    if (known.old.concat(known.now).includes(effect.word)) {
      autoLog(table, '상형문자 「' + effect.word + '」은(는) 이미 해독했어요.');
      return;
    }
    table.glyphs = { old: known.old, now: known.now.concat(effect.word) };
    if (!counterOf(table, GLYPH_COUNT)) {
      table.counters = (table.counters || []).concat({ name: GLYPH_COUNT, value: 0 });
    }
    counterOf(table, GLYPH_COUNT).value += 1;
    autoLog(
      table,
      '상형문자 「' + effect.word + '」을(를) 해독했어요(모두 ' + glyphCount(table) + '개) — 끝내기 창이 기록지의 「외계 상형문자」 칸에 적어요.',
    );
    happen('상형문자', { seat: seat ? seat.id : '' });
  }

  /* 이번에 푼 것 + 조종한 채 게임을 끝낸 고대 유물의 뒷면(카드 규칙 「게임 끝에 상형문자 기계」). */
  function glyphsFound(table) {
    const { old, now } = glyphBook(table);
    const kept = seatList(table)
      .flatMap((seat) => seat.play)
      .flatMap((asset) => MKH.auto.cardRulesLike(asset.code, /^게임 끝에 상형문자 (\S+)$/).map((found) => found[1]))
      .filter((word) => !old.concat(now).includes(word));
    return now.concat(Array.from(new Set(kept)));
  }

  /* 끝내기 창이 기록지에 적을 줄(js/logbook.js record). */
  function glyphLines(table) {
    return glyphsFound(table).map((text) => ({ kind: 'log', sec: GLYPH_SECTION, id: '', text }));
  }

  /* 결말을 걷는 동안의 기록지: 이번에 푼 것까지 적힌 것으로. */
  function bookWithGlyphs(table, book) {
    const found = glyphsFound(table).map((text) => ({ text }));
    return found.length ? Object.assign({}, book, { [GLYPH_SECTION]: (book[GLYPH_SECTION] || []).concat(found) }) : book;
  }

  Object.assign(CARD_EFFECTS, { glyphFound: effectGlyphFound });
  Object.assign(SETUP_STEPS, { glyphCarry: stepGlyphCarry });
  Object.assign(IF_CHECKS, {
    glyphsOf: (table, seat, cond) => {
      const known = glyphBook(table);
      return cond.words.filter((word) => known.old.concat(known.now).includes(word)).length >= cond.count;
    },
  });
  DIFFICULTY_CHECKS.glyphsOff = (table, seat, count) => count.base - Math.min(count.most, Math.floor(glyphCount(table) / count.each));
