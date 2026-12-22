  /* ── 조각 01_effects_world_zyroad.js — 공포의 추격전: 차가 달리고 부서지는 일(실행 room/state 079999_zzroad) ── */
  EFFECTS.push(
    [/^달리는 탑승물 이어진 길로$/, 'fleetRolls', () => ({}), ['달리는 탑승물마다 운전자가 고른 이어진 길로 옮기기', '달리는 탑승물 이어진 길로']],
    [
      /^탑승물 굴리기 (\S+) → (\S+)$/,
      'rollVehicle',
      (found) => ({ vehicle: found[1], place: found[2] }),
      ['그 탑승물을 그 장소로(행동 없이)', '탑승물 굴리기 u3 → u9'],
    ],
    [
      /^탑승물 부서짐 (\S+) 피해 (\d+)$/,
      'wreckVehicle',
      (found) => ({ vehicle: found[1], damage: Number(found[2]) }),
      ['탑승물을 게임에서 빼고 탄 사람마다 피해', '탑승물 부서짐 u3 피해 10'],
    ],
    [
      /^조우 덱 버려 특성 (\S+) 또는 카드 (\S+) 뽑기$/,
      'digUntil',
      (found) => ({ what: '특성', trait: found[1], codes: [], draw: true, or: { what: '카드', trait: '', codes: found[2].split('|') } }),
      ['둘 가운데 하나가 나올 때까지 조우 덱을 버리고 그 카드를 뽑기', '조우 덱 버려 특성 Vehicle 또는 카드 07099 뽑기'],
    ],
  );
