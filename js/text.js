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
    blood: '피',
    day: '☀',
    night: '☾',
    codex: '코덱스',
    per_investigator: '조사자당',
    guardian: '수호자',
    seeker: '탐구자',
    rogue: '무법자',
    mystic: '신비주의자',
    survivor: '생존자',
  };
  const SKILLS = ['willpower', 'intellect', 'combat', 'agility', 'wild'];
  /* 기호 글꼴(fonts/arkham-icons.woff — ArkhamDB 의 기호 글꼴)에서 그 기호의 글자. 카드 그림(js/cardart.js)의 본문에 기호를 그릴 때 쓴다.
     글꼴에 없는 기호는 MARKS 의 글자(만능 = 「?」 — 공식 카드와 같은 꼴), 그것도 없으면 ICONS 의 한국어 딱지로 대신 적는다. */
  const GLYPHS = {
    action: 'i',
    reaction: '!',
    fast: 'j',
    free: 'j',
    willpower: 'p',
    intellect: 'b',
    combat: 'c',
    agility: 'a',
    skull: 'k',
    cultist: 'l',
    tablet: 'q',
    elder_thing: 'n',
    elder_sign: 'o',
    auto_fail: 'm',
    bless: 'v',
    curse: 'w',
    frost: 'x',
    per_investigator: 'u',
    guardian: 'f',
    seeker: 'h',
    rogue: 'd',
    mystic: 'g',
    survivor: 'e',
  };
  /* 12-19 19:42 망령 「'만능' 버튼을 누르면 … ? 아이콘이 아니라 볼드체 '만능'이 적힘」: 기호 글꼴에 없는 기호를 카드 그림에 적을 글자. */
  const MARKS = { wild: '?' };

  function escape(value) {
    return String(value == null ? '' : value).replace(
      /[&<>"']/g,
      (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char],
    );
  }

  /* 「을(를) · 이(가) · 은(는) · 과(와) · (으)로」를 앞 글자 받침에 맞춰 하나로 고른다(한글 · 숫자 뒤만, 닫는 낫표는 건너뛴다). 웹툴 채팅의 josa 와 같은 규칙. */
  const JOSA = { '은(는)': ['은', '는'], '이(가)': ['이', '가'], '을(를)': ['을', '를'], '과(와)': ['과', '와'], '(으)로': ['으로', '로'] };
  const DIGITS_WITH_FINAL = '013678';
  const DIGITS_WITH_RIEUL = '178';
  const RIEUL = 8;

  function finalOf(char) {
    if (/\d/.test(char)) {
      return { any: DIGITS_WITH_FINAL.includes(char), rieul: DIGITS_WITH_RIEUL.includes(char) };
    }
    const final = (char.charCodeAt(0) - 0xac00) % 28;
    return { any: final > 0, rieul: final === RIEUL };
  }

  function josa(text) {
    /* 12-14 (전부 검토): 「증거!」을(를) 처럼 이름이 문장 부호로 끝나면 조사가 안 골라졌다 — 부호(! ? . … ” ")는 건너뛰고 그 앞 글자를 본다. */
    return String(text).replace(
      /([가-힣0-9])([!?.…~”"']*[」』)]?)(은\(는\)|이\(가\)|을\(를\)|과\(와\)|\(으\)로)/g,
      (whole, char, quote, particle) => {
        const final = finalOf(char);
        const withFinal = particle === '(으)로' ? final.any && !final.rieul : final.any;
        return char + quote + JOSA[particle][withFinal ? 0 : 1];
      },
    );
  }

  /* 12-09: 표에 없는 기호 중 상형문자(tdc_rune_x)는 「룬 X」로 — 본문에 영어 열쇠 글이 그대로 뜨지 않게. */
  function icon(code) {
    const label = ICONS[code] || letterMark(code) || code;
    return '<span class="ic ic-' + code + '">' + label + '</span>';
  }

  /* 카드 이름 끝의 표기를 화면 글로: 「고대 보관소 [tdc_rune_n]」 → 「고대 보관소 (룬 N)」, 「혼종 가재 [day]」 → 「혼종 가재 (낮)」.
     12-09: 가라앉은 도시 카드 이름에 표기가 글자 그대로 보였다. 같은 이름의 카드를 가리는 표시라 지우지 않고 읽히게 바꾼다(표 NAME_MARKS, 없으면 ICONS). */
  const NAME_MARKS = { day: '낮', night: '밤' };
  /* 글자가 붙은 기호: [꼴, 이름] — 「tdc_rune_x」 → 「룬 X」, 「seal_a」 → 「인장 A」(12-14 전부 검토: 지구의 끝자락 인장이 seal_a 로 그대로 보였다). */
  const LETTER_MARKS = [
    [/^tdc_rune_([a-z])$/, '룬'],
    [/^seal_([a-z])$/, '인장'],
  ];

  function letterMark(code) {
    const found = LETTER_MARKS.map(([shape, word]) => [shape.exec(code), word]).find(([hit]) => hit);
    return found ? found[1] + ' ' + found[0][1].toUpperCase() : '';
  }

  function nameMark(code) {
    return letterMark(code) || NAME_MARKS[code] || ICONS[code] || code;
  }

  function plainName(name) {
    return String(name || '').replace(/\[([a-z_]+)\]/g, (whole, code) => '(' + nameMark(code) + ')');
  }

  /* 12-14 (전부 검토 — 카드 6,116장 그려 보기): 헴록 베일 장소의 부제 「낮 [day]」가 표기째 보였다 — 부제는 글이 이미 뜻을 말하므로 표기만 뗀다. */
  function plainSub(subname) {
    return String(subname || '')
      .replace(/\s*\[[a-z_]+\]/g, '')
      .trim();
  }

  /* 12-09 16시 조우 카드 본문 검토: 분기 사이의 가로줄(<hr>)과 영어 원문의 이야기 글(<blockquote>)이 글자 그대로 보였다 — 줄 바꿈째 태그로 살린다. */
  function markup(raw) {
    return escape(raw)
      .replace(/&lt;(\/?)(b|i|em|strong|u|s|cite)&gt;/g, '<$1$2>')
      .replace(/&lt;br\s*\/?&gt;/g, '<br>')
      .replace(/\n?&lt;hr\s*\/?&gt;\n?/g, '<hr class="ctext-hr">')
      .replace(/\n?&lt;(\/?)blockquote&gt;\n?/g, '<$1blockquote>')
      .replace(/\[\[([^\]]+)\]\]/g, '<b class="trait">$1</b>')
      .replace(/\[([a-z_]+)\]/g, (whole, code) => icon(code))
      .replace(/\n/g, '<br>');
  }

  return { ICONS, GLYPHS, MARKS, SKILLS, escape, josa, icon, markup, plainName, plainSub };
})();
