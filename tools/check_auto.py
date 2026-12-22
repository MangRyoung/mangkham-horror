"""자동화 구문 점검 — python3 -I tools/check_auto.py (push 전 점검 5).

12-22: 손으로 적은 고대 표식 줄이 자료를 다시 만들 때마다 지워지고, 일 이름 하나(assetTokens)를 두 조각이 써서
뒤의 것이 앞의 것을 덮어 「자산에 충전 얹기」 카드 17장이 말없이 아무 일도 안 하던 것을 못 알아챘다. 그 두 가지를 저절로 본다.
"""

import collections
import json
import os
import re
import sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
# 앱이 뒤에서 만드는 표에 옮겨 담는 이름(TOKEN_EFFECTS → CARD_EFFECTS)
SAME_TABLE = {'TOKEN_EFFECTS': 'CARD_EFFECTS'}
TABLES = ('CARD_EFFECTS', 'NEEDS', 'IF_CHECKS', 'COUNT_OF', 'SETUP_STEPS')
TABLE_OPEN = re.compile(r'^  (?:const (\w+) = |Object\.assign\((\w+), )\{$')
TABLE_KEY = re.compile(r"^    (?:'([^']+)'|([\w가-힣]+))(?::|,$|\()")


def read(path):
    with open(os.path.join(ROOT, path), encoding='utf-8') as file:
        return file.read()


def lost_lines():
    """auto_manual.json 의 줄 가운데 data/auto.json 에 없는 것(일부러 걷은 scenDrop · 「!더미」 표시는 뺀다)."""
    manual, made = json.loads(read('tools/auto_manual.json')), json.loads(read('data/auto.json'))
    lost = []
    for bucket in ('cards', 'scen'):
        for code, lines in manual[bucket].items():
            dropped = manual['scenDrop'].get(code, []) if bucket == 'scen' else []
            have = made[bucket].get(code, [])
            if not code.startswith('@'):
                lost += [(code, line) for line in lines if line not in have and line != '!더미' and not line.startswith(tuple(dropped) or ('\0',))]
    return lost


def shadowed_names():
    """탁자의 표에 두 번 적힌 이름 — 뒤의 것이 앞의 것을 덮는다."""
    seen, table = collections.defaultdict(list), None
    for number, line in enumerate(read('room/state.js').split('\n'), 1):
        opened = TABLE_OPEN.match(line)
        if opened:
            table = opened.group(1) or opened.group(2)
            table = SAME_TABLE.get(table, table)
        elif line.startswith('  }'):
            table = None
        elif table in TABLES and TABLE_KEY.match(line):
            key = TABLE_KEY.match(line)
            seen[table, key.group(1) or key.group(2)].append(number)
    return [(table, name, lines) for (table, name), lines in seen.items() if len(lines) > 1]


def main():
    lost, shadowed = lost_lines(), shadowed_names()
    for code, line in lost:
        print('손 줄이 자료에 없음', code, line[:120])
    for table, name, lines in shadowed:
        print('같은 이름을 두 번', table, name, 'room/state.js', lines)
    print('손 줄 빠짐', len(lost), '· 겹친 이름', len(shadowed))
    sys.exit(1 if lost or shadowed else 0)


main()
