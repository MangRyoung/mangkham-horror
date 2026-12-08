/* 카드 글 표기를 화면 글로 바꾼다. 기호는 표 하나(ICONS)에서만 정한다. */
MKH.text = (function () {
  /* 12-09: 기호 그림 대신 짧은 한국어 딱지. 용어는 팀 용어집이 생기면 이 표만 고친다. */
  const ICONS = {
    action: '행동',
    reaction: '반응',
    fast: '빠른',
    free: '빠른',
    willpower: '의지',
    intellect: '지식',
    combat: '힘',
    agility: '민첩',
    wild: '만능',
    skull: '해골',
    cultist: '추종자',
    tablet: '석판',
    elder_thing: '옛 존재',
    elder_sign: '고대 표식',
    auto_fail: '자동 실패',
    bless: '축복',
    curse: '저주',
    frost: '서리',
    per_investigator: '조사자당',
    guardian: '수호자',
    seeker: '탐구자',
    rogue: '무법자',
    mystic: '신비주의자',
    survivor: '생존자',
  };
  const SKILLS = ['willpower', 'intellect', 'combat', 'agility', 'wild'];

  function escape(value) {
    return String(value == null ? '' : value).replace(
      /[&<>"']/g,
      (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char],
    );
  }

  function icon(code) {
    return '<span class="ic ic-' + code + '">' + (ICONS[code] || code) + '</span>';
  }

  function markup(raw) {
    return escape(raw)
      .replace(/&lt;(\/?)(b|i|em|strong|u)&gt;/g, '<$1$2>')
      .replace(/&lt;br\s*\/?&gt;/g, '<br>')
      .replace(/\[\[([^\]]+)\]\]/g, '<b class="trait">$1</b>')
      .replace(/\[([a-z_]+)\]/g, (whole, code) => icon(code))
      .replace(/\n/g, '<br>');
  }

  return { ICONS, SKILLS, escape, icon, markup };
})();
