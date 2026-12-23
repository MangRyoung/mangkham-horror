  /* ── 조각 03_syntax_vubars.js — 장소 · 주요사건이 거는 「적이 쓰러지려 하면 대신 …」(실행 room/state 079999_zzzzzzzbars) ── */
  SYNTAX.push([
    /^적 쓰러지는 대신( 여기)?(?: 특성 (\S+))?( 약점 빼고)?: (.+)$/,
    'foeInstead',
    (found) => ({ here: Boolean(found[1]), trait: found[2] || '', notWeak: Boolean(found[3]), effects: parseEffects(found[4]) }),
    ['그 적이(여기 있는 · 그 특성의) 쓰러지려 할 때 대신 하는 일', '적 쓰러지는 대신 특성 Cultist 약점 빼고: 이 적 남은 체력 1'],
  ]);
