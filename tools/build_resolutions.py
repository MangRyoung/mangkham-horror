"""시나리오 결말마다 할 일(data/resolutions.json)을 만든다.

    python -I tools/build_resolutions.py <arkham-cards-data 폴더>

12-14 망령 「시나리오마다 있는 선택지들은 자동화 다 되있어?」 → 「계속 계속 해」: 결말을 고른 뒤의 일(기록지에 적을 것 · 보너스 경험치 · 외상 · 얻는 카드)이 손이었다.
Arkham Cards 앱의 캠페인 자료(zzorba/arkham-cards-data)에 결말마다의 차례가 구조로 실려 있고, 한국어 번역(i18n/ko — 번역: 푸른이 님 등)도 있다.
결말의 이야기 글은 옮기지 않는다(12-09 망령 「효과 글만」) — 차례 가운데 효과가 달린 것만 옮긴다.

결말마다 줄의 목록: 종류 xp(보너스 경험치) · trauma(외상) · log(기록지에 적을 것) · bag(혼돈 주머니) · card(카드 얻기 · 빼기) · text(그 밖 — 글대로).
who 가 all · lead 이고 수가 정해진 xp · trauma 는 탁자의 끝내기 창이 정산 칸에 미리 넣는다(고칠 수 있다). 조건 · 선택이 낀 차례가 있으면 more(안내서를 마저 본다).
한국어 번역이 없는 글은 싣지 않고 more 로만 알린다.

만드는 것: { 참조 카드 번호: [ { id, name, lines: [...], more } ] }
"""
import glob
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HANGUL = re.compile('[가-힣]')
RESOLUTION_ID = re.compile(r'^R(\d+)$')
WHO = {'all': 'all', 'lead_investigator': 'lead'}
TRAUMA_KEYS = ('physical', 'mental')
# 앱 안에서만 뜻이 있는 물음(덱 고치기 화면 · 다른 캠페인에 알리기) — 할 일로 치지 않는다.
QUIET_INPUTS = ('upgrade_decks', 'send_campaign_link')
SAID_BY = ('card', 'bag', 'text')
# 효과 종류 → 줄의 종류(글은 그 차례의 글을 쓴다). 표에 없는 효과(campaign_data 등 앱 안쪽 것)는 줄을 만들지 않는다.
TEXT_KINDS = {'add_card': 'card', 'remove_card': 'card', 'add_weakness': 'card', 'replace_card': 'card', 'add_chaos_token': 'bag', 'remove_chaos_token': 'bag'}


def load(path):
    with open(path, encoding='utf-8') as handle:
        return json.load(handle)


def po_string(line):
    return json.loads(line[line.index('"') :])


def load_po(path):
    """msgid → msgstr. 여러 줄로 이어 적힌 글은 붙인다."""
    table, key, value, into = {}, '', '', None
    if not os.path.exists(path):
        return table
    for line in open(path, encoding='utf-8'):
        line = line.strip()
        if line.startswith('msgid '):
            if key and value:
                table[key] = value
            key, value, into = po_string(line), '', 'key'
        elif line.startswith('msgstr '):
            value, into = po_string(line), 'value'
        elif line.startswith('"') and into == 'key':
            key += po_string(line)
        elif line.startswith('"') and into == 'value':
            value += po_string(line)
    if key and value:
        table[key] = value
    return table


def korean(text, words):
    made = words.get(text or '', '')
    return made if HANGUL.search(made) else ''


def effect_lines(step, effect, words):
    """효과 하나 → 줄(없으면 빈 목록)과, 글을 못 실었는지."""
    kind = effect.get('type')
    who = WHO.get(effect.get('investigator'))
    text = korean(step.get('text'), words)
    if kind == 'campaign_log':
        logged = korean(effect.get('text'), words)
        return ([{'kind': 'log', 'text': logged}], False) if logged else ([], bool(effect.get('text')))
    if kind == 'earn_xp' and effect.get('bonus'):
        return ([{'kind': 'xp', 'who': who, 'by': effect['bonus']}], False) if who else ([{'kind': 'text', 'text': text}] if text else [], not text)
    if kind == 'trauma' and any(effect.get(key) for key in TRAUMA_KEYS) and who and not effect.get('killed') and not effect.get('insane'):
        return [dict({'kind': 'trauma', 'who': who}, **{key: effect[key] for key in TRAUMA_KEYS if effect.get(key)})], False
    if kind == 'trauma' or kind in TEXT_KINDS:
        return ([{'kind': TEXT_KINDS.get(kind, 'text'), 'text': text}] if text else [], not text)
    return [], False


def step_lines(step, words):
    """차례 하나 → 줄들과 「마저 봐야 하나」. 갈림 · 고르기는 글만(있으면) 싣고 more."""
    effects = (step.get('effects') or []) + ((step.get('input') or {}).get('effects') or [] if (step.get('input') or {}).get('type') == 'counter' else [])
    if step.get('type') in ('story', 'border') or (step.get('input') or {}).get('type') in QUIET_INPUTS:
        return [], False
    if step.get('type') and not effects:
        return [], True
    lines, more = [], False
    for effect in effects:
        made, missed = effect_lines(step, effect, words)
        lines += [line for line in made if line not in lines]
        more = more or missed
    # 그 차례의 글이 줄로 실렸으면 같은 차례의 「기록지」 줄은 그 글이 이미 말한다 — 화면에는 겹쳐 보이지 않게 표시해 둔다(said — 진행 기록에는 넣는다).
    if any(line['kind'] in SAID_BY for line in lines):
        lines = [dict(line, said=True) if line['kind'] == 'log' else line for line in lines]
    return lines, more


def resolution_name(resolution):
    found = RESOLUTION_ID.match(resolution.get('id') or '')
    return '결말 ' + found.group(1) if found else '결말 없음' if resolution.get('id') == 'no_resolution' else ''


def scenario_resolutions(scenario, words):
    by_id = {step.get('id'): step for step in scenario['steps']}
    by_resolution = {resolution.get('id'): resolution for resolution in scenario.get('resolutions') or []}
    out = []
    for resolution in scenario.get('resolutions') or []:
        name = resolution_name(resolution)
        if not name:
            continue
        lines, more = [], False
        waiting = list(resolution.get('steps') or [])
        seen = {resolution['id']}
        while waiting:
            step = by_id.get(waiting.pop(0))
            if not step:
                continue
            # 「결말 1 로 간다」 차례: 그 결말의 차례를 이어서 한다(같은 결말로 돌아오지 않게 한 번만).
            if step.get('type') == 'resolution':
                if step.get('resolution') not in seen:
                    seen.add(step.get('resolution'))
                    waiting = list((by_resolution.get(step.get('resolution')) or {}).get('steps') or []) + waiting
                continue
            made, missed = step_lines(step, words)
            lines += [line for line in made if line not in lines]
            more = more or missed
            # 종류 없는 차례가 품은 차례들은 이어서 한다(묶음).
            waiting = ([inner for inner in (step.get('steps') or []) if isinstance(inner, str)] if not step.get('type') else []) + waiting
        out.append({'id': resolution['id'], 'name': name, 'lines': lines, 'more': more})
    return out


def main():
    source = sys.argv[1]
    cards = load(os.path.join(ROOT, 'data', 'encounter.json'))
    references, by_name = {}, {}
    for card in cards:
        if card.get('type_code') == 'scenario':
            references.setdefault(card.get('encounter_code'), []).append(card['code'])
            by_name[(card.get('name_en') or '').lower()] = card.get('encounter_code')
    out = {}
    for path in sorted(glob.glob(os.path.join(source, 'campaigns', '**', '*.json'), recursive=True)):
        scenario = load(path)
        if not isinstance(scenario, dict) or not scenario.get('resolutions') or 'steps' not in scenario:
            continue
        key = scenario.get('id') if scenario.get('id') in references else by_name.get((scenario.get('scenario_name') or '').lower())
        if not key:
            continue
        folder = os.path.dirname(os.path.relpath(path, source))
        # 같은 기록지 항목의 번역이 다른 시나리오 파일에만 있기도 하다(집이 불탔다 — 회합에서 적고 한밤의 가면이 묻는다) — 캠페인 폴더의 번역을 모두 깔고 자기 것을 얹는다.
        words = {}
        for shared in sorted(glob.glob(os.path.join(source, 'i18n', 'ko', folder, '*.po'))):
            words.update(load_po(shared))
        words.update(load_po(os.path.join(source, 'i18n', 'ko', os.path.relpath(path, source)[:-5] + '.po')))
        made = scenario_resolutions(scenario, words)
        if any(resolution['lines'] for resolution in made):
            for reference in references[key]:
                out[reference] = made
    target = os.path.join(ROOT, 'data', 'resolutions.json')
    with open(target, 'w', encoding='utf-8') as handle:
        json.dump(out, handle, ensure_ascii=False, separators=(',', ':'), sort_keys=True)
    count = sum(len(made) for made in out.values())
    print('시나리오', len(out), '결말', count, '줄', sum(len(r['lines']) for made in out.values() for r in made), '· 마저 봐야 하는 결말', sum(1 for made in out.values() for r in made if r['more']))


if __name__ == '__main__':
    main()
