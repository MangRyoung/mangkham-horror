"""시나리오마다 조사자가 시작하는 장소(tools/starts.json)를 만든다.

    python -I tools/build_starts.py <arkham-cards-data 폴더>

12-14 망령 「할 거 계속 해」(전부 검토에서 남은 것 — 51개 시나리오는 조사자가 아무 데도 안 놓였다): 시작 장소는 캠페인 안내서에만 있다.
Arkham Cards 앱의 캠페인 자료(zzorba/arkham-cards-data — campaigns/ · return_campaigns/)에 안내서의 준비 차례가 글로 실려 있어,
그 가운데 조건 없이 늘 하는 차례(setup 목록에 바로 적힌 것)의 「Each investigator begins play at <장소>.」 한 문장만 읽는다.
갈리는 것(기록지에 따라 · 고르기 · 조사자마다 다른 곳)은 읽지 않는다 — 탁자가 「시작 장소를 골라 주세요」로 알린다.

만드는 것: { 참조 카드 번호: 장소 카드 번호 } — tools/build_auto.py 가 「세팅: 조사자 이동 <장소>」 줄로 얹는다(그 줄이 이미 있는 시나리오는 그대로).
"""
import glob
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BEGINS = re.compile(r'[Ee]ach investigator begins play (?:at|in) ([^.]+)\.')
FOLDERS = ('campaigns', 'return_campaigns')


def load(path):
    with open(path, encoding='utf-8') as handle:
        return json.load(handle)


def plain(name):
    """견줄 이름: 꼬리표 · 괄호 속 부제 · 앞의 the 를 떼고, 굽은 따옴표는 곧은 것으로."""
    bare = re.sub(r'\s*\([^)]*\)', '', re.sub(r'<[^>]+>', '', name)).replace('’', "'")
    return re.sub(r'^the ', '', bare.strip().lower())


def subname(name):
    found = re.search(r'\(([^)]*)\)', re.sub(r'<[^>]+>', '', name))
    return found.group(1).strip().lower() if found else ''


def start_name(scenario):
    """늘 하는 준비 차례에 적힌 시작 장소 이름. 없거나 둘 이상이면 None."""
    by_id = {step.get('id'): step for step in scenario['steps']}
    always, waiting = set(), list(scenario.get('setup') or [])
    while waiting:
        step_id = waiting.pop()
        if step_id not in always:
            always.add(step_id)
            step = by_id.get(step_id) or {}
            # 종류 없는 차례가 품은 차례들은 같이 늘 한다(묶음). 갈림(branch) · 물음(input)이 품은 것은 조건부라 따라가지 않는다.
            waiting += [inner for inner in (step.get('steps') or []) if isinstance(inner, str)] if not step.get('type') else []
    found = {match.group(1) for step in scenario['steps'] for match in BEGINS.finditer(step.get('text') or '')}
    fixed = {match.group(1) for step in scenario['steps'] if step.get('id') in always for match in BEGINS.finditer(step.get('text') or '')}
    return fixed.pop() if len(found) == 1 and fixed else None


def main():
    source = sys.argv[1]
    cards = load(os.path.join(ROOT, 'data', 'encounter.json'))
    scenes = load(os.path.join(ROOT, 'data', 'sced.json'))['scen']
    references, by_name = {}, {}
    for card in cards:
        if card.get('type_code') == 'scenario':
            references.setdefault(card.get('encounter_code'), []).append(card['code'])
            by_name[(card.get('name_en') or '').lower()] = card.get('encounter_code')
    starts, missed = {}, []
    for folder in FOLDERS:
        for path in sorted(glob.glob(os.path.join(source, folder, '**', '*.json'), recursive=True)):
            scenario = load(path)
            if not isinstance(scenario, dict) or 'steps' not in scenario:
                continue
            key = scenario.get('id') if scenario.get('id') in references else by_name.get((scenario.get('scenario_name') or '').lower())
            if not key:
                continue
            name = start_name(scenario)
            if not name:
                continue
            for reference in references[key]:
                scene = scenes.get(reference) or {}
                on_table = {spot[0] for spot in scene.get('start') or []} | set(scene.get('aside') or [])
                same = [card for card in cards if card.get('type_code') == 'location' and plain(card.get('name_en') or '') == plain(name)]
                mine = [card for card in same if card['code'] in on_table] or [card for card in same if card.get('encounter_code') == key]
                exact = [card for card in mine if subname(name) and (card.get('subname_en') or card.get('subname') or '').lower() == subname(name)]
                mine = exact or mine
                if mine:
                    starts.setdefault(reference, mine[0]['code'])
                else:
                    missed.append(key + ': ' + name)
    with open(os.path.join(ROOT, 'tools', 'starts.json'), 'w', encoding='utf-8') as handle:
        json.dump(dict(sorted(starts.items())), handle, ensure_ascii=False, indent=2)
        handle.write('\n')
    print('starts', len(starts), '· 장소를 못 찾음', len(missed))
    for line in sorted(set(missed)):
        print('  ', line)


if __name__ == '__main__':
    main()
