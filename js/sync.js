/* 이 브라우저의 문서(store)와 팀 DB 를 맞춘다. 서명했을 때만 움직인다.
   올리기: 문서를 고치면 2초 뒤 그 문서만. 받기: 사이트를 열 때 · 서명할 때 · 「새로 받기」를 누를 때 한 번씩.
   누구 것을 받나(SCOPE): mine = 내 것만(GM 은 전부), all = 모두의 것. */
MKH.sync = (function () {
  const SCOPE = { sheets: 'mine', campaigns: 'mine', scenarios: 'mine', investigators: 'all', cards: 'all', parties: 'all', translations: 'all' };
  /* 주인이 아니어도 누구나 고쳐 올리는 묶음: 팀 번역 · 파티(12-15 망령 「파티를 여러개 만들어서 관리」 — 다 같이 짜는 것). */
  const ANYONE = ['translations', 'parties'];
  const waiting = new Map();
  /* 아직 DB 에 닿지 못한 문서(「묶음/번호」). 로그인 안 해서 거절됐거나 올리기 전에 창을 닫은 것 —
     이것을 모르면 맞출 때 「DB 에 없으니 다른 기기에서 지운 것」으로 읽어 이 브라우저의 것까지 지운다(12-29). */
  const UNSENT = 'mkh.unsent.v1';
  const unsent = new Set(JSON.parse(localStorage.getItem(UNSENT) || '[]'));
  let timer = 0;

  const me = () => MKH.sign.me;
  const kindOf = (bucket) => MKH.config.share.kinds[bucket];

  /* 팀 번역 · 파티는 누구나 고친다. 그 밖에는 주인이나 GM 만 올린다. */
  function mayUpload(bucket, doc) {
    return Boolean(kindOf(bucket)) && Boolean(me().hash) && (ANYONE.includes(bucket) || MKH.sign.canEdit(doc));
  }

  function markUnsent(key, on) {
    if (on) {
      unsent.add(key);
    } else {
      unsent.delete(key);
    }
    localStorage.setItem(UNSENT, JSON.stringify([...unsent]));
  }

  async function flush() {
    const jobs = Array.from(waiting.values());
    waiting.clear();
    for (const job of jobs) {
      try {
        if (job.doc) {
          await MKH.share.put(kindOf(job.bucket), job.id, job.doc);
        } else {
          await MKH.share.remove(kindOf(job.bucket), job.id);
        }
        markUnsent(job.bucket + '/' + job.id, false);
      } catch (error) {
        MKH.app.status('팀 DB 에 저장하지 못했어요: ' + error.message);
        return;
      }
    }
    MKH.app.status('저장됨 · 팀 DB');
  }

  function schedule(bucket, id, doc) {
    waiting.set(bucket + '/' + id, { bucket, id, doc });
    markUnsent(bucket + '/' + id, Boolean(doc));
    clearTimeout(timer);
    timer = setTimeout(flush, 2000);
  }

  /* store.put 이 부른다: 주인 · 시각을 찍고 올릴 줄에 세운다. */
  function touched(bucket, doc) {
    if (!mayUpload(bucket, doc)) {
      return;
    }
    if (!doc.ownerHash) {
      doc.ownerHash = me().hash;
      doc.owner = me().name;
    }
    doc.at = Date.now();
    schedule(bucket, doc.id || doc.code, doc);
  }

  /* store.remove 가 부른다. */
  function removed(bucket, doc) {
    if (doc && doc.at && mayUpload(bucket, doc)) {
      schedule(bucket, doc.id || doc.code, null);
    }
  }

  function hiddenFromMe(doc) {
    return doc.gmOnly && !me().gm && doc.ownerHash !== me().hash;
  }

  /* 12-14 망령 「supa 사용량도 체크나 개선하고」: 고친 시각만 먼저 받아, 이 브라우저에 없거나 더 새로운 문서만 통째로 받는다(js/share.js stamps · rows). */
  /* 한 묶음을 맞춘다. 받은 것이 더 새것이면 덮고, 한 번도 안 올린 내 문서는 올리고,
     올린 적 있는데 DB 에 없는 내 문서는 다른 기기에서 지운 것이므로 여기서도 지운다. */
  async function pullBucket(bucket) {
    const all = SCOPE[bucket] === 'all' || me().gm;
    const stamps = await MKH.share.stamps(kindOf(bucket), all ? '' : me().hash);
    const remoteIds = new Set(stamps.map((stamp) => stamp.id));
    const newer = stamps.filter((stamp) => {
      const local = MKH.store.get(bucket, stamp.id);
      return !hiddenFromMe(stamp) && (!local || (stamp.at || 0) > (local.at || 0));
    });
    const rows = newer.length
      ? await MKH.share.rows(
          kindOf(bucket),
          newer.map((stamp) => stamp.id),
        )
      : [];
    rows.forEach((row) => MKH.store.putQuiet(bucket, row.data));
    MKH.store.list(bucket).forEach((doc) => {
      const id = doc.id || doc.code;
      const mine = !doc.ownerHash || doc.ownerHash === me().hash;
      const held = unsent.has(bucket + '/' + id);
      if (!mine || (remoteIds.has(id) && !held)) {
        return;
      }
      if (doc.at && !held) {
        MKH.store.removeQuiet(bucket, id);
      } else {
        touched(bucket, doc);
      }
    });
  }

  async function pull() {
    if (!me().hash || !MKH.share.ready()) {
      return;
    }
    MKH.app.status('팀 DB 와 맞추는 중이에요.');
    /* 올릴 것이 남은 채로 받으면 「DB 에 없는 내 문서 = 지워진 것」으로 잘못 읽으므로 먼저 다 올린다. */
    clearTimeout(timer);
    await flush();
    await MKH.sign.loadGm();
    for (const bucket of Object.keys(SCOPE)) {
      await pullBucket(bucket);
    }
    MKH.store.flush();
    MKH.app.status('');
    MKH.app.redraw();
  }

  return { touched, removed, pull };
})();
