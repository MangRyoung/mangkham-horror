/* 서명(이름 + 비밀 문구)과 GM 권한. 4판 제작기와 같은 방식: 비밀 문구의 해시 앞 24자가 곧 「나」다.
   화면에서 막는 것이라 DB 자체를 잠그는 것은 아니다. GM 이 아직 없으면 서명한 누구나 GM 을 맡을 수 있다. */
MKH.sign = (function () {
  const { escape } = MKH.text;
  const KEY = 'mkh.sign.v1';
  const me = { name: '', hash: '', gm: false };
  let gmDoc = { hashes: [], names: [] };

  async function sha256Hex(text) {
    const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  }

  function refresh() {
    me.gm = Boolean(me.hash && gmDoc.hashes.includes(me.hash));
    const button = document.getElementById('signBtn');
    button.textContent = me.hash ? me.name + (me.gm ? ' · GM' : '') : '서명하기';
    button.classList.toggle('signed', Boolean(me.hash));
    document.body.classList.toggle('is-gm', me.gm);
  }

  async function load() {
    let saved = null;
    try {
      saved = JSON.parse(localStorage.getItem(KEY));
    } catch (error) {
      saved = null;
    }
    if (saved && saved.secret) {
      me.name = saved.name || '';
      me.hash = (await sha256Hex('mkh:' + saved.secret)).slice(0, 24);
    }
    refresh();
  }

  async function loadGm() {
    const rows = await MKH.share.list(MKH.config.share.configKind);
    const row = rows.find((item) => item.id === 'gm');
    if (row && Array.isArray(row.data.hashes)) {
      gmDoc = row.data;
    }
    refresh();
  }

  /* 서명 명부: 해시 → 이름 한 줄(비밀 문구는 남기지 않는다). 팀 시트에 주인 이름을 보이는 데 쓴다. */
  async function noteSignature() {
    await MKH.share.put(MKH.config.share.signKind, me.hash, { name: me.name, at: Date.now() });
  }

  async function signIn(name, secret) {
    localStorage.setItem(KEY, JSON.stringify({ name, secret }));
    await load();
    await noteSignature();
  }

  function signOut() {
    localStorage.removeItem(KEY);
    me.name = '';
    me.hash = '';
    refresh();
  }

  async function claimGm() {
    gmDoc = { hashes: gmDoc.hashes.concat(me.hash), names: gmDoc.names.concat(me.name) };
    await MKH.share.put(MKH.config.share.configKind, 'gm', gmDoc);
    refresh();
  }

  /* 고칠 수 있는 문서인가: 주인이 없거나, 내 것이거나, 내가 GM. */
  function canEdit(doc) {
    return !doc.ownerHash || doc.ownerHash === me.hash || me.gm;
  }

  function dialogHtml() {
    const gmLine = gmDoc.names.length ? 'GM: ' + gmDoc.names.map(escape).join(', ') : '아직 GM 이 없어요.';
    if (!me.hash) {
      return (
        '<h2>서명하기</h2><p class="hint">이름과 비밀 문구를 넣으면 시트가 팀 DB 에 저장되고, 다른 기기에서 같은 서명으로 이어서 쓸 수 있어요. 비밀 문구는 이 브라우저에만 남아요.</p>' +
        '<label class="note"><span>이름</span><input id="signName" autocomplete="off"></label><label class="note"><span>비밀 문구</span><input id="signSecret" type="password" autocomplete="off"></label>' +
        '<p id="signError" class="hint signerr"></p><div class="bar"><span class="sp"></span><button class="ghost" data-sign="close">닫기</button><button data-sign="in">서명</button></div>'
      );
    }
    const canClaim = !me.gm && (!gmDoc.hashes.length || me.gm);
    return (
      '<h2>' +
      escape(me.name) +
      (me.gm ? ' · GM' : '') +
      '</h2><p class="hint">' +
      gmLine +
      '</p>' +
      '<div class="bar">' +
      (canClaim ? '<button class="ghost" data-sign="gm">GM 맡기</button>' : '') +
      '<button class="ghost" data-sign="pull">팀 DB 에서 새로 받기</button><span class="sp"></span>' +
      '<button class="ghost" data-sign="out">서명 지우기</button><button data-sign="close">닫기</button></div>'
    );
  }

  function openDialog() {
    const box = document.getElementById('signBox');
    box.innerHTML = dialogHtml();
    if (!box.open) {
      box.showModal();
    }
  }

  async function submit() {
    const name = document.getElementById('signName').value.trim();
    const secret = document.getElementById('signSecret').value;
    if (!name || secret.length < 4) {
      document.getElementById('signError').textContent = '이름과 네 글자 이상의 비밀 문구를 넣어 주세요.';
      return;
    }
    await signIn(name, secret);
    await MKH.sync.pull();
    openDialog();
  }

  async function onClick(event) {
    const action = (event.target.closest('[data-sign]') || { dataset: {} }).dataset.sign;
    try {
      if (action === 'in') {
        await submit();
      } else if (action === 'gm') {
        await claimGm();
        await MKH.sync.pull();
        openDialog();
      } else if (action === 'pull') {
        await MKH.sync.pull();
        document.getElementById('signBox').close();
      } else if (action === 'out') {
        signOut();
        openDialog();
      } else if (action === 'close') {
        document.getElementById('signBox').close();
      }
    } catch (error) {
      MKH.app.status(error.message);
    }
  }

  function init() {
    document.getElementById('signBtn').addEventListener('click', openDialog);
    document.getElementById('signBox').addEventListener('click', onClick);
  }

  return { me, load, loadGm, canEdit, init };
})();
