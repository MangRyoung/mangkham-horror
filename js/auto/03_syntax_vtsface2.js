  /* ── 조각 03_syntax_vtsface2.js — 뒷면이 판을 새로 까는 일(실행 room/state 079999_zzzzzzface2) ── */
  /* 12-23 09:35 망령 「뒷면과 토큰 몇 장 … 마저 하다」: 끝없는 순환 ~ 땅끝의 뒷면. */
  SYNTAX.push(
    [
      /^세팅: 앞에 놓기 (\d+|인원) (\S+?)(?: 표시 (\d+))?( 못 떠남)?$/,
      'step',
      (found) => ({ op: 'ownPlaces', count: Number(found[1]) || 0, from: found[2], marks: Number(found[3] || 0), hold: Boolean(found[4]) }),
      [
        '차례대로 조사자마다 무작위 장소를 자기 앞에 놓고 거기로 이동(더미:이름 · 번호들, 다른 조사자는 못 들어감)',
        '세팅: 앞에 놓기 인원 05250|05251',
      ],
    ],
    [/^세팅: 앞 장소 (열기|걷기)$/, 'step', (found) => ({ op: found[1] === '열기' ? 'openOwn' : 'mergeOwn' })],
    [
      /^세팅: 따로 둔 적 나눠 (출현|뽑기) (\S+)(?: 빼고 (\S+))?( 대표 빼고 한 번씩)?$/,
      'step',
      (found) => ({
        op: 'handOutFoes',
        trait: found[2],
        except: found[3] ? found[3].split('|') : [],
        draw: found[1] === '뽑기',
        others: Boolean(found[4]),
      }),
      [
        '조사자 차례대로 그 특성의 따로 둔 적을 하나씩 골라 자기 장소에(다 나올 때까지 / 대표 빼고 한 번씩) — 「뽑기」면 조우 카드로 뽑기',
        '세팅: 따로 둔 적 나눠 출현 Monster 빼고 05086',
      ],
    ],
    [/^세팅: 주요사건 파멸 모두 적으로 (\S+)$/, 'step', (found) => ({ op: 'agendaDoomTo', codes: found[1].split('|') })],
    [
      /^세팅: 그 카드 곁에 출현 (\S+) 곁 (\S+) 아니면 (\S+)$/,
      'step',
      (found) => ({ op: 'spawnBeside', code: found[1], beside: found[2].split('|'), other: found[3] }),
      ['그 카드가 있는 장소에(판에 없으면 뒤의 곳에) 따로 둔 적 출현', '세팅: 그 카드 곁에 출현 05220 곁 05228 아니면 곳:골라.특성.Sanctum'],
    ],
    [
      /^세팅: 장소 새로 깔기(?: 빼고 (\S+))?(?: 적 남기기 (\S+))?$/,
      'step',
      (found) => ({ op: 'freshBoard', except: (found[1] || '').split('|').filter(Boolean), foes: (found[2] || '').split('|').filter(Boolean) }),
      [
        '장소를 모두 치움(승점이 있고 단서가 없으면 승점 더미로 — 조사자는 쓰러지지 않고, 남기는 적 말고는 버림)',
        '세팅: 장소 새로 깔기 빼고 08649 적 남기기 08679',
      ],
    ],
    [
      /^세팅: 모두 모으기 @ (\S+)(?: 적 (\S+))?$/,
      'step',
      (found) => ({ op: 'gatherAll', places: found[1].split('|'), foes: (found[2] || '').split('|').filter(Boolean) }),
      ['모든 조사자(와 그 적들)를 그 장소로', '세팅: 모두 모으기 @ 칸:0,0 적 08679'],
    ],
    [
      /^세팅: 적 (\S+) (\d+)장만 남기고 따로 두기$/,
      'step',
      (found) => ({ op: 'keepFoes', codes: found[1].split('|'), count: Number(found[2]) }),
      ['판의 그 적을 n장만 남기고 따로 둠', '세팅: 적 08679 3장만 남기고 따로 두기'],
    ],
    [
      /^세팅: 적 (\S+) 장소 (\S+) 수만큼 (\d+)장씩 따로 두기$/,
      'step',
      (found) => ({ op: 'asideFoesBy', codes: found[1].split('|'), gone: found[2].split('|'), count: Number(found[3]) }),
      ['판에 없는 그 장소마다 그 적을 n장씩 따로 둠', '세팅: 적 08679 장소 08674|08675 수만큼 3장씩 따로 두기'],
    ],
    [
      /^세팅: 남은 따로 둔 카드로 조우 덱(?: 빼고 (\S+))?$/,
      'step',
      (found) => ({ op: 'asideDeck', except: (found[1] || '').split('|').filter(Boolean) }),
      ['따로 둔 적 · 재앙을 모두 섞어 조우 덱으로', '세팅: 남은 따로 둔 카드로 조우 덱 빼고 06060'],
    ],
    [
      /^세팅: 판의 적 모두 맞바꾸기 (\S+) → (\S+)$/,
      'step',
      (found) => ({ op: 'swapFoes', from: found[1], to: found[2] }),
      ['판의 그 적마다 따로 둔 다른 적으로(피해 · 토큰 · 붙은 카드 그대로)', '세팅: 판의 적 모두 맞바꾸기 06081 → 06082'],
    ],
    [
      /^세팅: 합쳐 한 적으로 (\S+) @ (\S+)$/,
      'step',
      (found) => ({ op: 'mergeFoes', codes: found[1].split('|'), places: found[2].split('|') }),
      ['승점 더미의 그 적들을 한 적으로(전투 · 회피는 가장 높은 값, 나머지는 합, 키워드 모두)', '세팅: 합쳐 한 적으로 06306|06307 @ 06299'],
    ],
  );
  SYNTAX.push([
    /^세팅: 이야기 나눠 처리 (\S+)$/,
    'step',
    (found) => ({ op: 'dealStories', codes: found[1].split('|') }),
    ['이야기 카드를 섞어 조사자 차례대로 한 장씩 나눠 처리', '세팅: 이야기 나눠 처리 05262|05263'],
  ]);
  SYNTAX.push([
    /^세팅: 앞에 적 놓기 (\S+)(?: 4인 대표 (\S+))?$/,
    'step',
    (found) => ({ op: 'ownFoes', code: found[1], lead: found[2] || found[1] }),
    ['조사자마다 그 적을 자기 장소에(4인이면 대표는 뒤의 적)', '세팅: 앞에 적 놓기 01180 4인 대표 01179'],
  ]);
  SYNTAX.push([
    /^세팅: 주요목적이자 주요사건 (\S+)( 파멸 그대로)?$/,
    'step',
    (found) => ({ op: 'bothDecks', code: found[1], keep: Boolean(found[2]) }),
    ['두 덱을 걷고 따로 둔 그 장을 주요목적이자 주요사건으로', '세팅: 주요목적이자 주요사건 08681'],
  ]);
