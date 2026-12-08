/* 탁자의 효과음. 소리 파일 없이 브라우저의 소리 합성(Web Audio)으로 그때그때 만든다 — 받을 파일이 없고 저작권 걱정도 없다.
   12-09 망령 「효과음이나 모션 작업도 해두고」: 카드 · 토큰 · 장소 · 적 · 단계 · 판정 결과 같은 탁자의 일마다 짧은 소리 하나.
   어떤 일에 어떤 소리를 낼지는 room/fx.js 의 표 KINDS 가 정한다. 켜고 끄기는 이 브라우저에 기억한다(탁자 메뉴 「효과음」). */
MKH.tablesound = (function () {
  const MUTE_KEY = 'mkh.room.mute';
  const MASTER_GAIN = 0.5;
  const NOISE_SECONDS = 1;
  /* 소리 표: 이름 → 음 조각들 [파형('noise' 는 바람 소리), 시작 Hz, 끝 Hz, 길이(초), 세기, 늦춤(초)].
     새 소리는 여기에 줄을 더한다 — 다른 곳에서 음을 따로 만들지 않는다. */
  const SOUNDS = {
    card: [['noise', 2200, 700, 0.09, 0.28, 0]],
    place: [
      ['noise', 1000, 300, 0.16, 0.3, 0],
      ['sine', 170, 110, 0.14, 0.22, 0.02],
    ],
    flip: [
      ['noise', 2600, 900, 0.07, 0.22, 0],
      ['noise', 1300, 500, 0.1, 0.22, 0.09],
    ],
    enemy: [
      ['sawtooth', 104, 62, 0.42, 0.2, 0],
      ['sine', 52, 40, 0.5, 0.3, 0],
    ],
    token: [
      ['triangle', 900, 640, 0.08, 0.26, 0],
      ['triangle', 1350, 980, 0.11, 0.2, 0.07],
    ],
    phase: [
      ['sine', 392, 392, 0.55, 0.2, 0],
      ['sine', 587, 587, 0.8, 0.14, 0.05],
    ],
    ok: [
      ['sine', 523, 523, 0.13, 0.22, 0],
      ['sine', 659, 659, 0.13, 0.22, 0.1],
      ['sine', 784, 784, 0.3, 0.22, 0.2],
    ],
    bad: [
      ['sine', 330, 247, 0.3, 0.22, 0],
      ['sine', 233, 165, 0.45, 0.2, 0.18],
    ],
    doom: [['sine', 73, 52, 0.9, 0.38, 0]],
    mend: [
      ['sine', 440, 660, 0.22, 0.16, 0],
      ['sine', 660, 880, 0.3, 0.12, 0.1],
    ],
    hurt: [
      ['noise', 900, 180, 0.12, 0.5, 0],
      ['sine', 150, 55, 0.22, 0.45, 0],
    ],
    fear: [
      ['sawtooth', 620, 240, 0.35, 0.12, 0],
      ['sine', 466, 233, 0.5, 0.2, 0.03],
    ],
    hit: [
      ['noise', 3200, 500, 0.08, 0.45, 0],
      ['square', 220, 70, 0.14, 0.22, 0.01],
    ],
    fall: [
      ['sine', 120, 38, 0.5, 0.4, 0],
      ['noise', 500, 120, 0.3, 0.25, 0.05],
    ],
    scene: [
      ['sine', 294, 294, 0.6, 0.16, 0],
      ['sine', 440, 440, 0.8, 0.12, 0.12],
      ['sine', 587, 587, 1, 0.1, 0.24],
    ],
  };
  let context = null;
  let noise = null;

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

  /* 소리 장치는 처음 소리를 낼 때 만든다. 브라우저는 사람이 한 번 누르기 전에는 소리를 막으므로, 막혀 있으면 깨워 본다. */
  function audio() {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!context && AudioContext) {
      context = new AudioContext();
    }
    if (context && context.state === 'suspended') {
      context.resume();
    }
    return context;
  }

  function noiseBuffer(device) {
    if (!noise) {
      noise = device.createBuffer(1, device.sampleRate * NOISE_SECONDS, device.sampleRate);
      const samples = noise.getChannelData(0);
      for (let index = 0; index < samples.length; index += 1) {
        samples[index] = Math.random() * 2 - 1;
      }
    }
    return noise;
  }

  /* 바람 소리 한 조각: 잡음을 좁은 띠만 통과시키며 높이를 내린다(카드가 스치는 소리). */
  function noiseSource(device, from, to, start, length) {
    const source = device.createBufferSource();
    const filter = device.createBiquadFilter();
    source.buffer = noiseBuffer(device);
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(from, start);
    filter.frequency.exponentialRampToValueAtTime(to, start + length);
    source.connect(filter);
    return [source, filter];
  }

  function toneSource(device, wave, from, to, start, length) {
    const source = device.createOscillator();
    source.type = wave;
    source.frequency.setValueAtTime(from, start);
    source.frequency.exponentialRampToValueAtTime(to, start + length);
    return [source, source];
  }

  function playPart(device, [wave, from, to, length, level, delay]) {
    const start = device.currentTime + delay;
    const [source, output] = wave === 'noise' ? noiseSource(device, from, to, start, length) : toneSource(device, wave, from, to, start, length);
    const gain = device.createGain();
    gain.gain.setValueAtTime(level * MASTER_GAIN, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    output.connect(gain);
    gain.connect(device.destination);
    source.start(start);
    source.stop(start + length + 0.05);
  }

  /* 이름으로 소리 하나. 꺼 두었거나, 소리 장치가 없거나, 아직 깨어나지 않았으면 조용히 넘어간다. */
  function play(name) {
    const device = muted() || !SOUNDS[name] ? null : audio();
    if (device && device.state === 'running') {
      SOUNDS[name].forEach((part) => playPart(device, part));
    }
  }

  return { play, toggle, muted, wake: audio };
})();
