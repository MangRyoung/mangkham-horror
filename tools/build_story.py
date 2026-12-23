"""막간 · 결말의 차례를 탁자가 그대로 걸을 수 있는 꼴로 옮긴다 — data/story/.

    python -I tools/build_story.py <arkham-cards-data 폴더>

12-23 01:59 망령 「'막간 II: 생존자들'에서 희생자가 되지 않은 인물이랑 이븐 가지의 분말을 덱에 추가할 기회를 줘야 하는 데, 여긴 그냥 글만 읽게 하고 끝나요」 ·
「시나리오 막간들도 이런 케이스들 다 검토해」: 전에는 갈림을 미리 펴서 물음 줄로 구워 실었는데, 못 읽은 갈림이 말없이 빠졌다.
이제 Arkham Cards 앱의 캠페인 자료(zzorba/arkham-cards-data)의 차례(steps) · 조건 · 고르기 · 효과를 그대로 싣고, 걷는 것은 js/guiderun.js 가 한다.
글은 한국어 번역(i18n/ko)으로 바꾸고, 번역이 없는 글은 원문 그대로 둔다(화면이 「원문」이라고 알린다).

만드는 것:
  data/story/index.json    { refs: { 참조 카드: 캠페인 폴더 }, interludes: { 폴더: [{ id, name, after(앞 시나리오의 참조 카드), prev(그 장면), before }] } }
  data/story/<폴더>.json   { scenes: { 시나리오 id: { name, refs, setup | resolutions, steps, back? } }, core: { 차례 }, texts: { '칸/항목': [적히는 글] }, titles: { 칸: 이름 }, labels: { 안쪽 표시: 켜는 고르기의 글 }, hiddenSections, partners, keyNames, places, supplies }
    setup = 막간의 차례 목록, prep = 시나리오의 준비 차례(캠페인 안내 창), resolutions = [{ id, name, text, steps }], asides = 시나리오 도중의 막간 [{ id, name, steps }], back = 「돌아온 …」 판에서 바뀌는 것(같은 꼴).
"""
import glob
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'tools'))
from build_guide import korean, load, load_po, resolution_name, section_titles, set_names_of, share_words  # noqa: E402

# 사람이 읽는 글이 든 열쇠 → 한국어로. 앱의 꾸밈 · 소리 자료는 싣지 않는다.
SAID_KEYS = ('text', 'title', 'subtext', 'prompt', 'description', 'confirm_text', 'linked_prompt', 'manual_prompt', 'masculine_text', 'name')
DROPPED_KEYS = ('narration', 'border', 'border_color', 'border_only', 'feminine_text', 'nonbinary_text', 'bullet_type', 'prompt_type', 'show_hidden_choices')
DUMMY = 'dummy'
# 탁자에서 할 일이 아닌 차례(배치 그림 · 앱 화면).
# 앱을 쓰는 법만 적힌 차례와 문장.
APP_STEPS = ('app_note', 'explain_token_swap', 'explain_arkhamdb_jenny', 'app_rule', 'save_decks_note', '$embark_note')
APP_SAID = re.compile(r'\n?(?:<i>)?(?:\(앱에서는 자동으로 반영됩니다\.\)|참고: 앱에서는 [^<]*|알아두기: 앱은 [^<]*|이 막간이 끝나고 덱을 향상할 때 앱에서 [^<]*|덱이 아컴디비 사이트에 업로드되는 경우[^<]*)(?:</i>)?')
SKIPPED_STEPS = ('location_setup', 'location_connectors', 'xp_count', 'table')
CORE = 'core.json'
# 준비 차례 가운데 탁자가 따로 하는 것: 타로 · 진행 중 단추 · 덱 고치기, 진홍색 열쇠의 이동 시간 · 상황 보고(세계지도 — js/atlas.js).
PREP_SKIPPED = ('$check_tarot_reading', '$play_scenario', '$upgrade_decks', '$travel_time', '$check_status_report')
# 번역이 없는 막간 이름.
INTERLUDE_WORDS = {'Prologue': '서막', 'Epilogue': '에필로그'}
# 앱이 이름 없이 형편(모두 후퇴 · 모두 쓰러짐 …)으로 고르는 결말의 이름. investigator_defeat 는 고르는 것이 아니라 쓰러진 조사자가 있으면 먼저 하는 차례다.
NAMELESS = {
    'no_resolution_resigned': '결말 없음 — 모두 후퇴',
    'no_resolution_defeated': '결말 없음 — 모두 쓰러짐',
    'no_resolution_act_1': '결말 없음 — 주요목적 1',
    'no_resolution_act_2': '결말 없음 — 주요목적 2',
}
# 참조 카드 한 장으로 여러 번 하는 시나리오(부 · 되풀이 · 저녁과 새벽) — 앱의 장면 id → 참조 카드. 차례는 여기 적힌 대로(room/story.js partsOf).
PARTS = {
    '04205': ['heart_of_the_elders_part_1', 'heart_of_the_elders_part_2'],
    '08501': ['ice_and_death_part_1', 'ice_and_death_part_2', 'ice_and_death_part_3'],
    '08549': ['fatal_mirage', 'fatal_mirage_2', 'fatal_mirage_3'],
    '08648': ['the_heart_of_madness_part_1', 'the_heart_of_madness_part_2'],
    '10704': ['fhv_prologue', 'dawn_of_the_second_day', 'dawn_of_the_final_day', 'the_final_evening'],
    '88001': ['fortune_and_folly_part_1', 'fortune_and_folly_part_2'],
}
PART_OF = {scene: reference for reference, scenes in PARTS.items() for scene in scenes}
# 조우 세트 번호 → 이름(main 이 채운다).
SET_NAMES = {}
VICTORY_COUNTERS = ('Victory display:', 'Experience:', 'Cards in victory display:')


def words_of(source, folder):
    """그 폴더의 번역을 모두 — 같은 글의 번역이 다른 시나리오 파일에만 있기도 하다."""
    words = {}
    for path in sorted(glob.glob(os.path.join(source, 'i18n', 'ko', folder, '*.po'))):
        words.update(load_po(path))
    return words


def plain_tags(text):
    """앱의 글꼴 · 자리 꾸밈을 우리 화면이 아는 꼴로(작은 대문자 = 굵게, 줄 긋기 = s, 나머지는 걷는다)."""
    text = re.sub(r'<(/?)(?:minicaps|smallcaps|game|innsmouth)>', r'<\1b>', text)
    text = re.sub(r'<(/?)strike>', r'<\1s>', text)
    text = re.sub(r'</?(?:fancy|fancy_u|typewriter|red|center|right)>', '', text)
    return APP_SAID.sub('', text)


def translated(node, words):
    if isinstance(node, list):
        return [translated(item, words) for item in node]
    if not isinstance(node, dict):
        return node
    made = {}
    for key, value in node.items():
        if key in DROPPED_KEYS or value == DUMMY:
            continue
        if key == 'encounter_sets' and node.get('type') == key:
            made[key] = [SET_NAMES.get(code, code) for code in value]
            continue
        # 승점을 세는 칸은 끝내기 창의 경험치가 이미 센다.
        if key == 'text' and value in VICTORY_COUNTERS and node.get('type') == 'counter':
            made['victory'] = True
        said = key in SAID_KEYS and isinstance(value, str)
        made[key] = plain_tags(korean(value, words) or value) if said else translated(value, words)
    return made


def named_steps(node):
    """차례 하나가 이어 부르는 차례들의 id."""
    if isinstance(node, list):
        return [found for item in node for found in named_steps(item)]
    if not isinstance(node, dict):
        return []
    found = []
    for key, value in node.items():
        if key in ('steps', 'choose_none_steps') and isinstance(value, list):
            found += [item for item in value if isinstance(item, str)]
        else:
            found += named_steps(value)
    return found


def reached(ids, steps, resolutions, core):
    """시작 차례들에서 닿는 차례만 { id: 차례 }. 「$…」 차례는 캠페인의 공통 차례(core)에서."""
    waiting, made, shared = list(ids), {}, {}
    while waiting:
        step_id = waiting.pop()
        pool, into = (core, shared) if step_id not in steps else (steps, made)
        step = pool.get(step_id)
        if not step or step_id in into or step_id in APP_STEPS or step.get('type') in SKIPPED_STEPS:
            continue
        into[step_id] = step
        waiting += named_steps(step)
        waiting += [item for item in (resolutions.get(step.get('resolution')) or {}).get('steps') or []]
    return made, shared


def resolution_row(resolution, words):
    row = {'id': resolution['id'], 'name': NAMELESS.get(resolution['id']) or resolution_name(resolution), 'steps': [item for item in resolution.get('steps') or [] if isinstance(item, str)]}
    title = korean(resolution.get('title'), words)
    text = korean(resolution.get('text'), words) or resolution.get('text')
    row.update({key: plain_tags(value) for key, value in (('title', title), ('text', text)) if value})
    return row


ASIDE = 'Scenario Interlude'


def aside_rows(scenario, words):
    """시나리오 도중에 하는 막간(「시나리오 막간: 실마리를 비추다」) [{ id, name, steps }] — 앱은 「진행」 차례의 고르기로 띄운다. id 는 끝낸 것을 적는 안쪽 표시."""
    rows = []

    def gather(node):
        if isinstance(node, list):
            for item in node:
                gather(item)
        if isinstance(node, dict):
            if node.get('text') == ASIDE and node.get('steps'):
                mark = next((one['id'] for one in node.get('effects') or [] if one.get('section') == 'hidden'), node['id'])
                name = korean(node.get('description'), words) or node.get('description')
                rows.append({'id': mark, 'name': name, 'steps': node['steps']})
            for value in node.values():
                gather(value)

    gather(scenario.get('steps') or [])
    return rows


# 카드가 「캠페인 안내의 [서고] 8 · 회상 II 를 읽습니다」라고 하는 항목: 앱은 「진행」 차례(또는 거기서 여는 「codex」 차례)의 고르기로 띄운다.
ENTRY_STEPS = ('codex', '$play_scenario')
ENTRY_ID = re.compile(r'^(codex|flashback)[ _]')


def entry_key(row):
    """카드가 부르는 이름: 「8」 · 「Θ」 · 「A」 · 「회상_II」."""
    word = row.get('text') or ''
    return word.replace('Flashback ', '회상_').replace('Codex ', '')


def entry_name(row, words):
    """화면에 보일 이름 — 「서고 8: 테오 피터스」 · 「회상 II」(번역이 없거나 어긋난 것은 부르는 이름으로)."""
    key = entry_key(row).replace('_', ' ')
    said = korean(row.get('description'), words) if row.get('description') else ''
    return said or (key if ' ' in key else '서고 ' + key)


def entry_rows(scenario, words):
    """안내의 항목들 [{ id: 'entry:8', entry: '8', name, steps: ['entry:8'] }]과 그 항목을 여는 차례. 형편에 따라 읽을 글이 다른 항목(계획했나 · 다시 읽나)은 한 차례의 선택지로 모으고, 걸을 때 맞는 것 하나를 읽는다."""
    rows, made = {}, {}

    def gather(node):
        if isinstance(node, list):
            for item in node:
                gather(item)
        if isinstance(node, dict):
            if ENTRY_ID.match(str(node.get('id'))) and node.get('steps'):
                key = entry_key(node)
                step_id = 'entry:' + key
                rows.setdefault(key, {'id': step_id, 'entry': key, 'name': entry_name(node, words), 'steps': [step_id]})
                step = made.setdefault(step_id, {'id': step_id, 'input': {'type': 'entry', 'choices': []}})
                step['input']['choices'].append(translated(node, words))
                return
            for value in node.values():
                gather(value)

    gather([step for step in scenario.get('steps') or [] if step.get('id') in ENTRY_STEPS])
    return list(rows.values()), made


class Folder:
    """캠페인 폴더 하나."""

    def __init__(self, source, folder):
        self.source, self.folder = source, folder
        self.words = words_of(source, folder)
        self.core = self.pool(load(os.path.join(source, folder, CORE)), self.words) if os.path.exists(os.path.join(source, folder, CORE)) else {}
        self.shared, self.scenes = {}, {}
        self.files, self.words_at = {}, {}
        for path in sorted(glob.glob(os.path.join(source, folder, '*.json'))):
            made = load(path)
            if isinstance(made, dict) and made.get('id') and 'steps' in made and os.path.basename(path) not in (CORE, 'campaign.json'):
                self.files[made['id']] = made
                # 번역 파일은 시나리오 id 가 아니라 자료 파일의 이름을 따른다.
                self.words_at[made['id']] = dict(self.words, **load_po(os.path.join(source, 'i18n', 'ko', folder, os.path.splitext(os.path.basename(path))[0] + '.po')))

    def pool(self, scenario, words):
        return {step['id']: translated(step, words) for step in scenario.get('steps') or []}

    def scene(self, scenario, words, base=None):
        """시나리오 하나 → { setup | resolutions, steps }. setup = 막간의 차례, prep = 시나리오의 준비 차례. base = 「돌아온」 판이 고치는 본편(차례를 그 위에 얹는다)."""
        steps = dict((base or {}).get('all') or {}, **self.pool(scenario, words))
        kind = scenario.get('type') or (base or {}).get('type')
        rows = [resolution_row(item, words) for item in scenario.get('resolutions') or []] or (base or {}).get('resolutions') or []
        setup = (scenario.get('setup') or (base or {}).get('setup') or []) if kind in ('interlude', 'epilogue') else []
        prep = [] if setup else [item for item in scenario.get('setup') or (base or {}).get('setup') or [] if item not in PREP_SKIPPED]
        entries, opened = entry_rows(scenario, words)
        steps.update(opened)
        asides = aside_rows(scenario, words) + entries or (base or {}).get('asides') or []
        starts = setup + prep + [item for row in rows + asides for item in row['steps']]
        made, shared = reached(starts, steps, {row['id']: row for row in rows}, self.core)
        self.shared.update(shared)
        return {'type': kind, 'setup': setup, 'prep': prep, 'resolutions': rows, 'asides': asides, 'steps': made, 'all': steps}

    def texts(self):
        """조건이 보는 기록지 항목마다 적힐 수 있는 글(한국어 · 번역이 없으면 원문)."""
        found = {}

        def gather(node, words):
            if isinstance(node, list):
                for item in node:
                    gather(item, words)
            if isinstance(node, dict):
                text = node.get('text') or node.get('masculine_text')
                if str(node.get('type', '')).startswith('campaign_log') and 'options' not in node and text and text != DUMMY and '#name#' not in text:
                    made = korean(text, words) or text
                    rows = found.setdefault('{}/{}'.format(node.get('section'), node.get('id')), [])
                    rows += [] if made in rows else [made]
                for value in node.values():
                    gather(value, words)

        for scenario in self.files.values():
            gather(scenario, self.words)
        return found


def flag_labels(scenes, core):
    """안쪽 표시(hidden)를 켜는 고르기의 글 — 안쪽 표시가 안 남은(전에 끝낸) 진행에서 사람에게 물을 말."""
    found = {}

    def gather(node, said):
        if isinstance(node, list):
            for item in node:
                gather(item, said)
        if isinstance(node, dict):
            here = node['text'] if 'id' in node and isinstance(node.get('text'), str) and 'effects' in node else said
            if node.get('type') == 'campaign_log' and node.get('section') == 'hidden' and 'options' not in node and not node.get('remove') and here:
                found.setdefault('hidden/{}'.format(node.get('id')), here)
            for value in node.values():
                gather(value, here)

    gather([scenes, core], '')
    return found


def campaign_facts(source, folder, words):
    """걷는 데 드는 캠페인의 붙박이 자료: 앱 화면에 안 보이는 칸 · 탐사대원 · 진홍색 열쇠의 이름 · 세계지도 도시의 이름."""
    campaign = load(os.path.join(source, folder, 'campaign.json'))
    log = (campaign.get('campaign') or campaign).get('campaign_log') or []
    keys = {one['id']: korean(one.get('name'), words) or one.get('name') for row in log for one in row.get('scarlet_keys') or []}
    places = (campaign.get('map') or {}).get('locations') or []
    return {
        'places': {one['id']: {'name': korean(one['name'], words) or one['name']} for one in places},
        'hiddenSections': [row['id'] for row in log if row.get('hidden')],
        'partners': [one['code'] for row in log for one in row.get('partners') or []],
        'keyNames': keys,
    }


def supply_names(node, found):
    """탐험 물자 { id: 이름 } — 가게(supplies)와 쓰기에 적힌 것."""
    if isinstance(node, list):
        for item in node:
            supply_names(item, found)
    if isinstance(node, dict):
        if 'cost' in node and 'name' in node:
            found[node['id']] = node['name']
        for value in node.values():
            supply_names(value, found)
    return found


def kept_scene(scene, name, refs):
    row = {'name': name, 'steps': scene['steps']}
    row.update({key: value for key, value in (('type', scene['type']), ('refs', refs), ('setup', scene['setup']), ('prep', scene['prep']), ('resolutions', scene['resolutions']), ('asides', scene['asides'])) if value})
    return row


def scene_name(scenario, words):
    title = scenario.get('full_name') if scenario.get('type') == 'interlude' else scenario.get('scenario_name')
    name = korean(title, words) or korean(scenario.get('scenario_name'), words) or title or scenario['id']
    return INTERLUDE_WORDS.get(name, name)


def references_of(cards):
    references, by_name = {}, {}
    for card in cards:
        if card.get('type_code') == 'scenario':
            references.setdefault(card.get('encounter_code'), []).append(card['code'])
            by_name[(card.get('name_en') or '').lower()] = card.get('encounter_code')
    named = lambda scenario: references.get(scenario['id']) or references.get(by_name.get((scenario.get('scenario_name') or '').lower())) or []
    return lambda scenario: [PART_OF[scenario['id']]] if scenario['id'] in PART_OF else [code for code in named(scenario) if code not in PARTS]


def build_folder(source, folder, back_folder, refs_of):
    main = Folder(source, folder)
    out = {}
    for scenario_id, scenario in main.files.items():
        words = main.words_at[scenario_id]
        made = main.scene(scenario, words)
        main.scenes[scenario_id] = made
        if made['setup'] or made['resolutions'] or made['prep']:
            out[scenario_id] = kept_scene(made, scene_name(scenario, words), refs_of(scenario))
    texts, core = main.texts(), {}
    if back_folder:
        back = Folder(source, back_folder)
        back.words = dict(main.words, **back.words)
        back.core = dict(main.core, **back.core)
        for scenario in back.files.values():
            base = main.scenes.get(scenario.get('original_id') or scenario['id'])
            made = back.scene(scenario, dict(main.words, **back.words_at[scenario['id']]), base) if base else None
            if made and (made['setup'] or made['resolutions']):
                row = out[scenario.get('original_id') or scenario['id']]
                row['back'] = {key: made[key] for key in ('setup', 'prep', 'resolutions', 'asides') if made[key]}
                row['back']['steps'] = {key: step for key, step in made['steps'].items() if row['steps'].get(key) != step}
        for key, rows in back.texts().items():
            texts[key] = texts.get(key, []) + [text for text in rows if text not in texts.get(key, [])]
        core = {key: step for key, step in back.shared.items() if main.shared.get(key) != step}
    made = {'scenes': out, 'core': main.shared, 'texts': texts, 'titles': section_titles(source, folder, main.words)}
    made['labels'] = {key: said for key, said in flag_labels(out, main.shared).items() if key not in texts}
    made.update({key: value for key, value in dict(campaign_facts(source, folder, main.words), supplies=supply_names(out, {}), backCore=core).items() if value})
    return made


def start_marks(campaign):
    """캠페인을 시작할 때 앱이 켜 두는 안쪽 표시(헴록 베일의 첫째 날 낮 · 오즈의 준비) — 탁자가 맨 처음 형편으로 삼는다(room/story.js contextOf)."""
    campaign = campaign.get('campaign') or campaign
    steps = {step['id']: step for step in campaign.get('steps') or []}
    begins = [steps[name] for name in campaign.get('setup') or [] if name in steps and steps[name].get('hidden')]
    marks = {}
    for effect in (one for step in begins for one in step.get('effects') or [] if one.get('hidden')):
        if effect['type'] == 'campaign_log':
            marks[effect['section'] + '/' + effect['id']] = True
        elif effect['type'] == 'campaign_log_count':
            marks[effect['section'] + '/' + effect['id']] = effect['value']
    return marks


def interlude_rows(source, folder, scenes):
    """막간 목록 — 자리는 캠페인 목록(campaign.json scenarios)에서 바로 앞 시나리오의 참조 카드(after) · 바로 뒤(before). 목록에 없는 막간은 맨 뒤에."""
    campaign = load(os.path.join(source, folder, 'campaign.json'))
    order = (campaign.get('campaign') or campaign).get('scenarios') or []
    refs = {key: scene.get('refs') for key, scene in scenes.items() if scene.get('refs')}
    rows = []
    for scenario_id, scene in scenes.items():
        if 'setup' not in scene:
            continue
        at = order.index(scenario_id) if scenario_id in order else len(order)
        rows.append(
            {
                'at': at,
                'id': scenario_id,
                'name': scene['name'],
                'after': next((refs[item] for item in reversed(order[:at]) if item in refs), []),
                'prev': next((item for item in reversed(order[:at]) if item in refs), ''),
                'before': next((refs[item] for item in order[at + 1 :] if item in refs), []),
            }
        )
    rows.sort(key=lambda row: row.pop('at'))
    return rows


# 원본 번역의 틀린 글자 — 다른 자료와 이름이 같아야 기록을 찾는다(build_data.py 에도 같은 줄).
MISSPELT = {'햄록': '헴록'}


def spelt(text):
    for wrong, right in MISSPELT.items():
        text = text.replace(wrong, right)
    return text


def write(path, made):
    with open(path, 'w', encoding='utf-8') as handle:
        handle.write(spelt(json.dumps(made, ensure_ascii=False, separators=(',', ':'), sort_keys=True)))


def main():
    source = sys.argv[1]
    share_words(source)
    cards = load(os.path.join(ROOT, 'data', 'encounter.json'))
    refs_of = references_of(cards)
    SET_NAMES.update(set_names_of(source))
    backs = {}
    for path in sorted(glob.glob(os.path.join(source, 'return_campaigns', '*', 'campaign.json'))):
        backs[load(path).get('original_id')] = os.path.relpath(os.path.dirname(path), source)
    target = os.path.join(ROOT, 'data', 'story')
    os.makedirs(target, exist_ok=True)
    index = {'refs': {}, 'interludes': {}}
    for path in sorted(glob.glob(os.path.join(source, 'campaigns', '*', 'campaign.json'))):
        folder = os.path.relpath(os.path.dirname(path), source)
        name = os.path.basename(folder)
        made = build_folder(source, folder, backs.get(name), refs_of)
        if not made['scenes']:
            continue
        made['parts'] = {reference: scenes for reference, scenes in PARTS.items() if scenes[0] in made['scenes']}
        for scene in made['scenes'].values():
            index['refs'].update({reference: name for reference in scene.get('refs') or []})
        start = start_marks(load(path))
        if start:
            made['start'] = start
        rows = interlude_rows(source, folder, made['scenes'])
        if rows:
            index['interludes'][name] = rows
        write(os.path.join(target, name + '.json'), made)
    write(os.path.join(target, 'index.json'), index)
    print('시나리오', len(index['refs']), '· 막간', sum(len(rows) for rows in index['interludes'].values()), '·', len(index['interludes']), '캠페인')


if __name__ == '__main__':
    main()
