  /* ── 조각 01_effects_world_zwound.js — 치유(한 대상 · 도합) · 피해와 공포 옮기기(실행 room/state 0795_wounds) ── */
  /* 12-23 00:30 망령 「도합 회복시키는 건지, 아니면 그냥 대상을 회복시키는 건지 구분하고 한 번만 누르게」 · 00:31 「ui 창 하나에서 해결 할 수 있게」:
     「골라 치유 … n」 = 대상 하나를 한 번 골라 n 모두(원문 「from an investigator or Ally asset」), 「나눠 치유 … n」 = 여럿에게 도합 n(원문 「from among」 — 창 하나에서 나눔),
     「상처 옮기기」 = 카드 사이로 도합 n(토미 멀둔 — 창 하나에서 옮김).
     누구를: 없음 = 같은 장소의 조사자 · 조력자, 조사자만 · 아무 카드 · 내 카드 · 나와 조력자(내 조력자) · 나만 · 이 카드, 「자산 특성 X」 = 조력자 대신 그 특성. 어디까지: 이어진 곳까지 · 어디든. */
  const HEAL_KINDS = '(피해|공포|피해\\|공포|피해와 공포)';
  const HEAL_SCOPE = '( 조사자만| 아무 카드| 내 카드| 나와 조력자| 나만| 이 카드(?! 빼고)| 자산 특성 \\S+)?( 이어진 곳까지| 어디든)?( 이 카드 빼고)?';

  function woundKinds(text) {
    return text.split(/\||와 /).map((word) => TAKE_KEYS[word]);
  }

  function healScope(who, reach, except) {
    const word = (who || '').trim();
    const trait = word.startsWith('자산 특성 ') ? word.slice(6) : '';
    return { who: trait ? '' : word, trait: trait || 'Ally', reach: (reach || '').trim(), except: Boolean(except) };
  }

  const WOUND_ENDS = '(나|이 카드|내 자산|내 카드|주인 카드|같은 장소 카드|같은 장소 자산|같은 장소 조사자와 조력자)';

  EFFECTS.push(
    [
      new RegExp('^골라 치유 ' + HEAL_KINDS + ' (\\d+)' + HEAL_SCOPE + '(?: 뒤 (\\{.+\\}))?$'),
      'healPick',
      (found) => ({
        kinds: woundKinds(found[1]),
        both: found[1].includes('와'),
        count: Number(found[2]),
        scope: healScope(found[3], found[4], found[5]),
        then: found[6] ? parseLinked(found[6]) : [],
      }),
      ['대상 하나를 골라 그만큼 치유(뒤 = 치유한 다음의 일)', '골라 치유 피해 3'],
    ],
    [
      new RegExp('^나눠 치유 ' + HEAL_KINDS + ' (\\d+)' + HEAL_SCOPE + '( 한 대상)?(?: 하나마다 (\\{.+\\}))?$'),
      'healSplit',
      (found) => ({
        kinds: woundKinds(found[1]),
        count: Number(found[2]),
        scope: healScope(found[3], found[4], found[5]),
        one: Boolean(found[6]),
        each: found[7] ? parseLinked(found[7]) : [],
      }),
      ['여럿에게 도합 그만큼 치유 — 창 하나에서 나눔(한 대상 = 한 카드의 피해와 공포를 섞어)', '나눠 치유 피해|공포 2'],
    ],
    [
      new RegExp('^모두 치유 ' + HEAL_KINDS + ' (\\d+)' + HEAL_SCOPE + '$'),
      'healSweep',
      (found) => ({ kinds: woundKinds(found[1]), count: Number(found[2]), scope: healScope(found[3], found[4], found[5]) }),
      ['그 카드마다 그만큼 치유', '모두 치유 공포 1 이어진 곳까지'],
    ],
    [
      new RegExp('^상처 옮기기 ' + HEAL_KINDS + ' (\\d+): ' + WOUND_ENDS + ' → ' + WOUND_ENDS + '( 한 장)?( 또는 반대)?(?: 쓰러질 때마다 (.+))?$'),
      'woundMove',
      (found) => ({
        kinds: woundKinds(found[1]),
        count: Number(found[2]),
        from: found[3],
        to: found[4],
        one: Boolean(found[5]),
        back: Boolean(found[6]),
        fallen: found[7] ? parseLinked(found[7]) : [],
      }),
      ['피해 · 공포를 도합 그만큼 다른 카드로 — 창 하나에서 옮김', '상처 옮기기 피해|공포 2: 나 → 내 자산 한 장 또는 반대'],
    ],
  );

