  /* ── 조각 01_effects_world_zyabyss.js — 심연에서 나온 카드의 일(실행 room/state 079999_abyss) ── */
  EFFECTS.push(
    [
      /^심연 동굴 놓기 (\S+) @ (\S+)$/,
      'abyssCave',
      (found) => ({ code: found[1], at: found[2] }),
      ['심연에서 나온 장소를 그 장소 옆에 이어 놓기', '심연 동굴 놓기 10716 @ u12'],
    ],
    [/^주민 데려가기 (\S+)$/, 'takeFriend', (found) => ({ code: found[1] }), ['따로 둔 주민을 자산 면으로 조종', '주민 데려가기 10694']],
    [
      /^더미 (\S+) 밑 (\S+)장에서 적 모두 뽑고 나머지 게임에서 빼기$/,
      'pileFoesOut',
      (found) => ({ name: found[1], count: Number(found[2]) }),
      ['더미 맨 밑 몇 장에서 한 면짜리 적을 모두 뽑고 나머지는 게임에서 빼기', '더미 심연 밑 3장에서 적 모두 뽑고 나머지 게임에서 빼기'],
    ],
  );
  MORE_IF_CONDS.push([/^모두 본래 조사자$/, () => ({ kind: 'trueSelves', want: true })]);
