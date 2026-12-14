/* 탁자의 효과음. 웹툴(오레마스)에 이미 있는 효과음 파일(sfx/ · 블루 아카이브 · 포켓몬)을 같은 사이트에서 불러 쓴다.
   12-09 망령 「효과음이나 모션 작업도 해두고」: 카드 · 토큰 · 장소 · 적 · 단계 · 판정 결과 같은 탁자의 일마다 짧은 소리 하나.
   12-09 14:25 망령 「효과음 전체적으로 좀 이상하긴 한데. 포켓몬쪽 효과음들 있잖아. 왜 창작했어」: 브라우저 합성음을 걷고 웹툴의 효과음 파일로 바꿨다
   (시노비가미 방 sg_room 의 SOUNDS 와 같은 방식). 크기는 웹툴의 효과음 크기 설정(om_vol_se)을 따르고, 웹툴에서 효과음을 꺼 두었으면 울리지 않는다.
   어떤 일에 어떤 소리를 낼지는 room/fx.js 의 표 KINDS 가 정한다. 탁자 메뉴 「효과음」으로 탁자만 따로 끌 수도 있다(이 브라우저에 기억). */
MKH.tablesound = (function () {
  const MUTE_KEY = 'mkh.room.mute';
  const VOLUME_KEY = 'om_vol_se';
  const DEFAULT_VOLUME = 0.7;
  const BASE = 'https://mangryoung.github.io/oremas/sfx/';
  /* 12-09 14:28 망령 「효과음 중첩해서 들리는 것 같고」: 소리는 한 번에 하나 — 앞 소리가 난 지 이 시간(ms)이 안 됐으면 새 소리는 버린다
     (내가 고친 것이 방을 돌아 다시 그려질 때 · 한 번에 여러 가지가 바뀔 때 겹쳐 나지 않게). */
  const SOUND_GAP = 450;
  /* 소리 표: 이름 → [파일(sfx/ 아래), 크기 배율]. 새 소리는 여기에 줄을 더한다 — 소리를 바꾸려면 이 표만. */
  const SOUNDS = {
    card: ['ba/SE_CardDraw_01.mp3', 0.5],
    place: ['ba/SE_Book_01.mp3', 0.55],
    step: ['ba/SE_FootStep_04a.mp3', 0.55],
    flip: ['ba/SE_CardShuffle_01.mp3', 0.45],
    enemy: ['ba/SE_HeavyFootStep_01.mp3', 0.55],
    token: ['ba/SE_Dice_01.mp3', 0.5],
    phase: ['ba/SE_Bell_01.mp3', 0.4],
    ok: ['ba/SE_Granted_01.mp3', 0.4],
    bad: ['ba/SE_RetroMiss_01.mp3', 0.4],
    doom: ['ba/SE_Heartbeat_01.mp3', 0.55],
    mend: ['ba/SE_Magic_01.mp3', 0.4],
    hurt: ['pk/Punch_Heavy.mp3', 0.5],
    fear: ['ba/SE_Fear_02.mp3', 0.45],
    hit: ['pk/Punch_Heavy.mp3', 0.5],
    fall: ['pk/Dead.mp3', 0.45],
    scene: ['ba/SE_Spotlight_01.mp3', 0.4],
  };
  let lastAt = 0;
  /* 12-14 효과음 시험(소리마다 길이를 재 보니 공포 3.8초 · 종 3.3초 · 치유 2.1초 · 쓰러짐 — SOUND_GAP 은 시작만 띄워서 긴 소리의 꼬리에 다음 소리가 겹쳤다):
     지금 울리는 소리를 기억해 두고 새 소리를 낼 때 멈춘다 — 정말로 한 번에 하나. */
  let playing = null;

  /* 이 브라우저에 기억한 값. 보관소를 못 쓰는 곳(사생활 보호 창 등)에서는 켜진 것으로 친다. */
  function muted() {
    try {
      return localStorage.getItem(MUTE_KEY) === '1';
    } catch (error) {
      return false;
    }
  }

  function toggle() {
    try {
      localStorage.setItem(MUTE_KEY, muted() ? '0' : '1');
    } catch (error) {
      MKH.app.status('이 브라우저에서는 효과음 설정을 기억하지 못해요.');
    }
    return !muted();
  }

  /* 웹툴의 효과음 설정: 꺼 두었는지, 크기. */
  function webtoolMuted() {
    return Boolean(window.OM_PREFS && window.OM_PREFS.get().seMute);
  }

  function webtoolVolume() {
    try {
      const stored = localStorage.getItem(VOLUME_KEY);
      return stored === null ? DEFAULT_VOLUME : Number(stored);
    } catch (error) {
      return DEFAULT_VOLUME;
    }
  }

  function tooSoon() {
    const now = Date.now();
    if (now - lastAt < SOUND_GAP) {
      return true;
    }
    lastAt = now;
    return false;
  }

  /* 이름으로 소리 하나. 꺼 두었거나 방금 다른 소리를 냈으면 조용히 넘어간다. 브라우저가 아직 소리를 막아 두었으면(사람이 한 번도 안 눌렀으면) 그대로 버린다. */
  function play(name) {
    if (!SOUNDS[name] || muted() || webtoolMuted() || tooSoon()) {
      return;
    }
    const [file, scale] = SOUNDS[name];
    try {
      const sound = new Audio(BASE + file);
      sound.volume = Math.min(1, Math.max(0, webtoolVolume() * scale));
      if (playing) {
        playing.pause();
      }
      playing = sound;
      sound.play().catch(() => {});
    } catch (error) {
      /* 소리를 못 내는 브라우저 — 소리 없이 넘어간다. */
    }
  }

  return { play, toggle, muted };
})();
