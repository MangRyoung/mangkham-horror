/* 카드 한 장짜리 그림. TTS 묶음 시트(한 장이 7500×7350px · 카드 70칸)를 카드 칸마다 배경으로 깔면 스크롤 · 마우스 올리기마다 큰 그림을 다시 깐다
   (12-09 망령 「렉은 스크롤 할 때 카드 위에 커서 올릴 때 그냥 전체적으로 나는데」) — 시트를 한 번 받아 카드 칸만 잘라 이 브라우저(IndexedDB)에 넣어 두고 쓴다.
   판에 놓이는 카드는 작은 그림(폭 SMALL_WIDTH), 크게 보기는 원본 크기 한 칸. 자르지 못하면(저장 공간 · 받기 실패) 옛 방식(시트 배경)으로 그린다. */
MKH.cardimg = (function () {
  const DB_NAME = 'mkh-cardimg';
  const STORE = 'cuts';
  const SMALL_WIDTH = 300;
  const QUALITY = 0.86;
  const BIG = '#b';
  /* 자른 그림의 주소(blob:), 자르는 중인 약속, 못 자른 것(옛 방식으로), 그림 자리(실패했을 때 옛 방식으로 그리려고). */
  const urls = new Map();
  const pending = new Map();
  const failed = new Set();
  const specs = new Map();
  const sheetJobs = new Map();
  let line = Promise.resolve();
  let opening = null;

  function keyOf(image, big) {
    return image.url + '#' + image.index + (big ? BIG : '');
  }

  /* 옛 방식: 시트를 통째로 배경에 깔고 칸 자리로 민다. 한 장짜리 그림(1×1)과 못 자른 카드에 쓴다. */
  function sheetStyle(image) {
    const column = image.index % image.columns;
    const row = Math.floor(image.index / image.columns);
    const x = image.columns > 1 ? (column / (image.columns - 1)) * 100 : 0;
    const y = image.rows > 1 ? (row / (image.rows - 1)) * 100 : 0;
    const size = image.columns * 100 + '% ' + image.rows * 100 + '%';
    return 'background-image:url(' + image.url + ');background-size:' + size + ';background-position:' + x.toFixed(3) + '% ' + y.toFixed(3) + '%';
  }

  function cutStyle(url) {
    return 'background-image:url(' + url + ');background-size:100% 100%';
  }

  function database() {
    if (!opening) {
      opening = new Promise((resolve) => {
        const request = indexedDB.open(DB_NAME, 1);
        request.onupgradeneeded = () => request.result.createObjectStore(STORE);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => resolve(null);
      }).catch(() => null);
    }
    return opening;
  }

  async function stored(key) {
    const db = await database();
    if (!db) {
      return null;
    }
    return new Promise((resolve) => {
      const request = db.transaction(STORE).objectStore(STORE).get(key);
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => resolve(null);
    });
  }

  async function keep(entries) {
    const db = await database();
    if (!db) {
      return;
    }
    await new Promise((resolve) => {
      const transaction = db.transaction(STORE, 'readwrite');
      entries.forEach(([key, blob]) => transaction.objectStore(STORE).put(blob, key));
      transaction.oncomplete = resolve;
      transaction.onerror = resolve;
      transaction.onabort = resolve;
    });
  }

  /* 시트(bitmap)의 한 칸을 width 폭 그림으로. */
  function cell(bitmap, image, index, width) {
    const cellWidth = bitmap.width / image.columns;
    const cellHeight = bitmap.height / image.rows;
    const height = Math.round((width * cellHeight) / cellWidth);
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext('2d');
    context.imageSmoothingQuality = 'high';
    const column = index % image.columns;
    const row = Math.floor(index / image.columns);
    context.drawImage(bitmap, column * cellWidth, row * cellHeight, cellWidth, cellHeight, 0, 0, width, height);
    return canvas.convertToBlob({ type: 'image/webp', quality: QUALITY });
  }

  /* 시트를 받아 푼 다음 일(work)을 하고 바로 놓는다(풀면 200MB 남짓이라 한 번에 한 장씩 — line 으로 줄 세운다). */
  function withSheet(image, work) {
    const run = async () => {
      const response = await fetch(image.url, { mode: 'cors' });
      const bitmap = await createImageBitmap(await response.blob());
      try {
        return await work(bitmap);
      } finally {
        bitmap.close();
      }
    };
    const job = line.then(run);
    line = job.catch(() => null);
    return job;
  }

  /* 시트의 모든 칸을 작은 그림으로 잘라 넣어 둔다. 같은 시트는 한 번만. */
  function cutSmalls(image) {
    if (!sheetJobs.has(image.url)) {
      const job = withSheet(image, async (bitmap) => {
        const entries = [];
        for (let index = 0; index < image.columns * image.rows; index += 1) {
          entries.push([image.url + '#' + index, await cell(bitmap, image, index, SMALL_WIDTH)]);
        }
        await keep(entries);
        return new Map(entries);
      });
      sheetJobs.set(image.url, job);
    }
    return sheetJobs.get(image.url);
  }

  async function produce(key, image, big) {
    const saved = await stored(key);
    if (saved) {
      return saved;
    }
    if (!big) {
      return (await cutSmalls(image)).get(key);
    }
    const blob = await withSheet(image, (bitmap) => cell(bitmap, image, image.index, Math.round(bitmap.width / image.columns)));
    await keep([[key, blob]]);
    return blob;
  }

  /* 그 그림을 기다리던 카드 칸(붙은 묶음과 문서 — 채팅 카드)에 그림을 깐다. */
  function paint(key) {
    const style = urls.has(key) ? cutStyle(urls.get(key)) : sheetStyle(specs.get(key));
    MKH.dom.all('[data-cut]').forEach((element) => {
      if (element.dataset.cut === key) {
        element.style.cssText = style;
        element.removeAttribute('data-cut');
        element.classList.remove('cutwait');
      }
    });
  }

  function request(key, image, big) {
    if (pending.has(key)) {
      return;
    }
    specs.set(key, image);
    const job = produce(key, image, big)
      .then((blob) => urls.set(key, URL.createObjectURL(blob)))
      .catch(() => failed.add(key))
      .then(() => {
        pending.delete(key);
        paint(key);
      });
    pending.set(key, job);
  }

  /* 카드 칸에 달 것: { style, mark }. 잘라 둔 그림이 있으면 바로 그것, 없으면 자르기를 맡기고 표시(data-cut)만 달아 둔다 — 다 되면 paint 가 채운다.
     크게 보기(big)는 기다리는 동안 작은 그림을 먼저 보인다. */
  function of(image, big) {
    const key = keyOf(image, big);
    const single = image.columns * image.rows === 1;
    if (single || failed.has(key) || !window.OffscreenCanvas || !window.createImageBitmap) {
      return { style: sheetStyle(image), mark: '' };
    }
    if (urls.has(key)) {
      return { style: cutStyle(urls.get(key)), mark: '' };
    }
    request(key, image, big);
    const small = big ? urls.get(keyOf(image, false)) : null;
    return { style: small ? cutStyle(small) : '', mark: ' data-cut="' + MKH.text.escape(key) + '"', wait: !small };
  }

  /* 카드 한 칸의 그림(Blob). 판 위 적의 스탠딩(room/foeart.js)이 그림 칸을 다시 자르려고 쓴다. 받지 못하면 null. */
  async function blob(image, big) {
    try {
      if (image.columns * image.rows === 1) {
        return await (await fetch(image.url, { mode: 'cors' })).blob();
      }
      if (!window.OffscreenCanvas || !window.createImageBitmap) {
        return null;
      }
      return await produce(keyOf(image, big), image, big);
    } catch (error) {
      return null;
    }
  }

  return { of, blob };
})();
