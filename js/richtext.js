/* 카드 글 칸: 기호 · 굵은 글 · 특성을 표기(`[action]` · `<b>…</b>` · `[[마법]]`) 그대로가 아니라 보이는 모양대로 적는 칸.
   12-09 15:21 망령 「<b> 나 [action] 뭐 이런건 그대로 옮길 필요 없지 않아? ㅋㅋ...더 이쁘게 고칠 수 있잖아 편하게 넣게도」:
   칸 안에서는 기호가 딱지로, 굵은 글은 굵게 보이고 위의 단추로 커서 자리에 넣는다. 저장되는 글은 전과 같은 표기라 카드 그림 · 탁자 · 자료와 그대로 맞는다.
   표기를 손으로 쳐도 된다 — 칸에서 나갈 때 딱지로 바뀐다. 쓰는 곳: 커스텀 카드 편집(js/cardedit.js) · 커스텀 조사자의 능력(js/custom.js). */
MKH.richtext = (function () {
  const { escape } = MKH.text;
  /* 단추로 넣는 기호(차례대로). 새 기호는 여기에 더한다 — 글자는 text.ICONS. */
  const SYMBOLS = [
    'action',
    'reaction',
    'fast',
    'willpower',
    'intellect',
    'combat',
    'agility',
    'wild',
    'skull',
    'cultist',
    'tablet',
    'elder_thing',
    'elder_sign',
    'per_investigator',
  ];
  /* 글 모양 단추: [명령, 딱지, 풀이]. bold = 굵게(강제 · 폭로 같은 말머리), trait = 특성(굵은 기울임). */
  const STYLES = [
    ['bold', '굵게', '고른 글을 굵게 — 강제 · 폭로 같은 말머리'],
    ['trait', '특성', '고른 글을 특성으로 — 괴물 · 마법 같은 특성 이름'],
  ];
  const TRAIT_SAMPLE = '특성';

  function chip(code) {
    return (
      '<span class="ic ic-' + code + ' rchip" contenteditable="false" data-sym="' + code + '">' + escape(MKH.text.ICONS[code] || code) + '</span>'
    );
  }

  /* 표기 → 칸에 보일 모양. */
  function toHtml(raw) {
    return escape(raw || '')
      .replace(/&lt;(\/?)(b|i)&gt;/g, '<$1$2>')
      .replace(/\[\[([^\]]+)\]\]/g, '<b class="trait">$1</b>')
      .replace(/\[([a-z_]+)\]/g, (whole, code) => chip(code))
      .replace(/\n/g, '<br>');
  }

  /* 칸에 보이는 모양 → 표기. 브라우저가 줄을 div 로 가르기도 하고 br 로 가르기도 해서 둘 다 줄바꿈으로 읽는다. */
  const WRAPS = {
    B: (inner, node) => (node.classList.contains('trait') ? '[[' + inner + ']]' : '<b>' + inner + '</b>'),
    STRONG: (inner) => '<b>' + inner + '</b>',
    I: (inner) => '<i>' + inner + '</i>',
    EM: (inner) => '<i>' + inner + '</i>',
  };
  const BLOCKS = ['DIV', 'P'];

  function toText(node) {
    return Array.from(node.childNodes)
      .map((child) => {
        if (child.nodeType === Node.TEXT_NODE) {
          return child.nodeValue.replace(/ /g, ' ');
        }
        if (child.nodeType !== Node.ELEMENT_NODE) {
          return '';
        }
        if (child.dataset.sym) {
          return '[' + child.dataset.sym + ']';
        }
        if (child.tagName === 'BR') {
          return '\n';
        }
        const inner = toText(child);
        if (BLOCKS.includes(child.tagName)) {
          return '\n' + inner.replace(/\n$/, '');
        }
        return inner && WRAPS[child.tagName] ? WRAPS[child.tagName](inner, child) : inner;
      })
      .join('');
  }

  /* 글 칸의 값: 이 칸이면 표기로 바꿔서, 보통 글 칸이면 그 값 그대로. */
  function read(field) {
    return field.classList.contains('rich') ? toText(field).replace(/^\n/, '') : field.value;
  }

  /* 단추 줄 + 칸. attributes 는 칸에 달 표시(`data-cf="text"` 처럼 — 눌림 · 입력을 듣는 쪽이 이걸로 알아본다). */
  function html(attributes, value, label) {
    const symbols = SYMBOLS.map(
      (code) =>
        '<button type="button" class="ghost mini" data-richsym="' +
        code +
        '" title="' +
        escape(MKH.text.ICONS[code]) +
        ' 기호 넣기">' +
        chip(code) +
        '</button>',
    );
    const styles = STYLES.map(
      ([command, word, help]) =>
        '<button type="button" class="ghost mini rstyle-' + command + '" data-richcmd="' + command + '" title="' + help + '">' + word + '</button>',
    );
    return (
      '<div class="richbox"><div class="richbar">' +
      styles.join('') +
      '<span class="richsep"></span>' +
      symbols.join('') +
      '</div><div class="rich" contenteditable="true" spellcheck="false" role="textbox" aria-multiline="true" aria-label="' +
      escape(label) +
      '" ' +
      attributes +
      '>' +
      toHtml(value) +
      '</div></div>'
    );
  }

  /* 붙은 묶음(shadow root) 안에서는 문서가 아니라 그 묶음에 커서 자리를 묻는다. */
  function selectionOf(editor) {
    const root = editor.getRootNode();
    return root.getSelection ? root.getSelection() : document.getSelection();
  }

  /* 커서가 이 칸 안에 없으면 칸 맨 끝에 둔다. */
  function focusIn(editor) {
    const selection = selectionOf(editor);
    if (selection && selection.rangeCount && editor.contains(selection.anchorNode)) {
      return;
    }
    editor.focus();
    const range = document.createRange();
    range.selectNodeContents(editor);
    range.collapse(false);
    selection.removeAllRanges();
    selection.addRange(range);
  }

  const COMMANDS = {
    bold: () => document.execCommand('bold'),
    trait: (editor) => {
      const picked = String(selectionOf(editor) || '').trim();
      document.execCommand('insertHTML', false, '<b class="trait">' + escape(picked || TRAIT_SAMPLE) + '</b>&nbsp;');
    },
  };

  function changed(editor) {
    editor.dispatchEvent(new Event('input', { bubbles: true }));
  }

  /* 단추 줄의 눌림. 처리했으면 true. */
  function onClick(event) {
    const button = event.target.closest('[data-richsym], [data-richcmd]');
    if (!button) {
      return false;
    }
    const editor = button.closest('.richbox').querySelector('.rich');
    focusIn(editor);
    if (button.dataset.richsym) {
      document.execCommand('insertHTML', false, chip(button.dataset.richsym) + '&nbsp;');
    } else {
      COMMANDS[button.dataset.richcmd](editor);
    }
    changed(editor);
    return true;
  }

  /* 한 번만 건다(탭마다): 단추를 눌러도 칸의 커서가 날아가지 않게 하고, 붙여 넣기는 글만 받고, 칸에서 나가면 손으로 친 표기를 딱지로 바꾼다. */
  function bind(element) {
    element.addEventListener('mousedown', (event) => {
      if (event.target.closest('[data-richsym], [data-richcmd]')) {
        event.preventDefault();
      }
    });
    element.addEventListener('paste', (event) => {
      if (event.target.closest('.rich')) {
        event.preventDefault();
        document.execCommand('insertText', false, event.clipboardData.getData('text/plain'));
      }
    });
    element.addEventListener('focusout', (event) => {
      if (event.target.classList && event.target.classList.contains('rich')) {
        event.target.innerHTML = toHtml(read(event.target));
      }
    });
  }

  return { html, read, onClick, bind };
})();
