  /* ── 조각 03_syntax_vymore.js — 뒷면의 세팅 일 셋째 묶음: 심연으로 · 뒷면 적 놓기 · 쓴 열쇠 딸려 주기(실행 room/state 079999_zzzzzzzzzzzzleft6) ── */
  SYNTAX.push(
    [
      /^세팅: (남은|쓰러진) 조사자 심연으로$/,
      'step',
      (found) => ({ op: 'takenByAbyss', standing: found[1] === '남은' }),
      [
        '남은 조사자를 쓰러뜨리고(쓰러진 = 이미 쓰러진 조사자까지) 저마다 심연의 힘 +1 · 기록지에 「…의 존재가 심연으로 끌려갔다」',
        '세팅: 남은 조사자 심연으로',
      ],
    ],
    [
      /^세팅: 대표 덱 위 뒷면 적 (\d+) 3인이상 (\d+) @ (\S+) 전투 (\d+) 체력 (\d+) 회피 (\d+) 피해 (\d+) 특성 (\S+)$/,
      'step',
      (found) => ({
        op: 'leadDeckFoes',
        count: Number(found[1]),
        many: Number(found[2]),
        code: found[3],
        mods: { fight: Number(found[4]), health: Number(found[5]), evade: Number(found[6]), damage: Number(found[7]), horror: 0 },
        trait: found[8],
      }),
      [
        '대표 조사자 덱 맨 위 카드를 뒷면으로, 그 수치 · 특성의 적으로 그 장소에',
        '세팅: 대표 덱 위 뒷면 적 1 3인이상 2 @ 여기 전투 2 체력 2 회피 2 피해 1 특성 Monster',
      ],
    ],
    [
      /^세팅: 쓴 열쇠 하나 딸려 주기 (\S+)$/,
      'step',
      (found) => ({ op: 'keyWithCard', code: found[1] }),
      [
        '그 카드를 받는 조사자가 쓴 열쇠 하나도 가져올 수 있게(그 카드의 「딸려 온 쓴 열쇠 하나 가져오기」 줄이 묻는다)',
        '세팅: 쓴 열쇠 하나 딸려 주기 07082',
      ],
    ],
    [
      /^세팅: 덱에 있으면 플레이 영역에 둘지 묻기 (\S+)$/,
      'step',
      (found) => ({ op: 'deckToPlayAsk', code: found[1] }),
      ['그 카드가 덱(이나 첫 손)에 있는 조사자마다 찾아서 플레이 영역에 둘지 묻기(덱은 섞음)', '세팅: 덱에 있으면 플레이 영역에 둘지 묻기 02219'],
    ],
  );
