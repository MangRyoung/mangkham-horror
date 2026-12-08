"""TTS 모드 SCED 의 내려받기 저장소(Chr1Z93/SCED-downloads)에서 ArkhamDB 에 없는 것만 뽑아 data/sced.json 을 만든다.

쓰는 법: python tools/build_sced.py <SCED-downloads 폴더>
뽑는 것: 장소의 연결 기호, 시나리오 구성(조우 덱 · 주요사건 · 주요목적 · 처음 놓이는 장소와 자리 · 따로 둔 카드),
카드 그림 자리(스프라이트 시트 주소와 칸 번호) — 영어판과 한국어 언어 팩.
12-09 망령 「지역별 이미지 카드는 어딨고 뒷면 장소는 어딨고 연결되어 있는 길은 어딨고」.
"""
import glob
import json
import os
import sys

ROW_STEP = 6.55
COL_STEP = 7.65


def load(path):
    with open(path, encoding='utf-8') as handle:
        return json.load(handle)


def notes_of(obj, base):
    """오브젝트의 GMNotes(JSON 글이거나 따로 둔 파일)를 dict 로."""
    raw = obj.get('GMNotes')
    path = obj.get('GMNotes_path')
    if not raw and path:
        full = os.path.join(base, path)
        raw = open(full, encoding='utf-8').read() if os.path.exists(full) else ''
    try:
        value = json.loads(raw) if raw else {}
    except ValueError:
        value = {}
    return value if isinstance(value, dict) else {}


class Sheets:
    """그림 시트 목록. 같은 시트는 한 번만 싣는다."""

    def __init__(self):
        self.rows = []
        self.index = {}

    def add(self, deck):
        key = (deck.get('FaceURL'), deck.get('BackURL'), deck.get('NumWidth'), deck.get('NumHeight'), bool(deck.get('UniqueBack')))
        if key not in self.index:
            self.index[key] = len(self.rows)
            self.rows.append([key[0], key[1], key[2] or 1, key[3] or 1, 1 if key[4] else 0])
        return self.index[key]


def image_of(obj, sheets):
    decks = obj.get('CustomDeck') or {}
    card_id = obj.get('CardID')
    if not decks or card_id is None:
        return None
    deck = decks.get(str(card_id // 100)) or next(iter(decks.values()))
    return [sheets.add(deck), card_id % 100]


def children(obj, obj_path):
    """가방 · 덱 안의 오브젝트들을 (오브젝트, 파일 경로) 로. 덱은 같은 카드가 여러 번 나올 수 있다."""
    folder = obj_path[: -len('.json')]
    for name in obj.get('ContainedObjects_order') or []:
        path = os.path.join(folder, name + '.json')
        if os.path.exists(path):
            yield load(path), path
    for child in obj.get('ContainedObjects') or []:
        yield child, obj_path


def card_ids(obj, obj_path, base):
    """오브젝트(카드 · 덱 · 가방) 아래의 카드 번호를 모두 편다."""
    if obj.get('Name') in ('Card', 'CardCustom'):
        card = notes_of(obj, base).get('id')
        return [card] if card else []
    found = []
    for child, path in children(obj, obj_path):
        found.extend(card_ids(child, path, base))
    return found


# 카드 번호 → 영어 이름(data/encounter.json — build_data.py 가 먼저 만든다). 판본 묶음을 알아보는 데 쓴다.
CARD_NAMES = {card['code']: card.get('name_en') for card in json.load(open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'data', 'encounter.json'), encoding='utf-8'))}
VARIANT_MAX = 3
# 이름은 같지만 판본이 아니라 서로 다른 방인 것(「과거의 메아리」의 역사 협회 층마다의 방들). None 은 이름을 모르는 카드.
NOT_VARIANTS = {'Historical Society', None}


def location_stack(obj, obj_path, base):
    """같은 장소의 판본 묶음인가: 덱 안의 카드가 모두 장소이고, 이름이 같고, 석 장 이하다.
    이름이 다르거나 장수가 많은 장소 덱(아컴 숲 · 전시실 …)은 뽑아 쓰는 더미라 판에 놓지 않는다."""
    if obj.get('Name') not in ('Deck', 'DeckCustom'):
        return False
    cards = [child for child, path in children(obj, obj_path)]
    kinds = {notes_of(child, base).get('type') for child in cards}
    names = {CARD_NAMES.get(notes_of(child, base).get('id')) for child in cards}
    return kinds == {'Location'} and len(names) == 1 and not names & NOT_VARIANTS and len(cards) <= VARIANT_MAX


def grid(placed):
    """TTS 좌표 → 칸. 위쪽 줄이 x 가 큰 쪽, 왼쪽 칸이 z 가 큰 쪽이다(한밤의 가면 배치로 확인)."""
    if not placed:
        return []
    top = max(item[1] for item in placed)
    left = max(item[2] for item in placed)
    return [[code, round((top - x) / ROW_STEP), round((left - z) / COL_STEP)] for code, x, z in placed]


# 조우 덱이 놓이는 자리(TTS 좌표). 이름이 비어 있는 덱이 여기 있으면 조우 덱이다(양육장 — 장소까지 섞인 조우 덱에 이름이 없다).
ENCOUNTER_SPOT = (-3.9, 5.7)
SPOT_REACH = 1.0


def at_encounter_spot(child, memory):
    position = memory.get(child.get('GUID'), {}).get('pos')
    if child.get('Name') not in ('Deck', 'DeckCustom') or not position:
        return False
    return abs(position['x'] - ENCOUNTER_SPOT[0]) < SPOT_REACH and abs(position['z'] - ENCOUNTER_SPOT[1]) < SPOT_REACH


def scenario_of(box, box_path, base):
    state_path = os.path.join(base, box.get('LuaScriptState_path') or '')
    memory = load(state_path).get('ml', {}) if os.path.isfile(state_path) else {}
    result = {'enc': {}, 'agenda': [], 'act': [], 'aside': [], 'start': []}
    references = []
    placed = []
    for child, path in children(box, box_path):
        nick = child.get('Nickname') or ''
        label = nick.lower()
        notes = notes_of(child, base)
        ids = card_ids(child, path, base)
        if notes.get('type') == 'ScenarioReference':
            references.append(notes.get('id', ''))
        elif label == 'encounter deck' or (not nick and at_encounter_spot(child, memory)):
            for code in ids:
                result['enc'][code] = result['enc'].get(code, 0) + 1
        elif label == 'agenda deck':
            result['agenda'] = ids[::-1]
        elif label == 'act deck':
            result['act'] = ids[::-1]
        elif notes.get('type') == 'Location' and child.get('GUID') in memory:
            position = memory[child['GUID']]['pos']
            placed.append((notes['id'], position['x'], position['z']))
        elif child.get('GUID') in memory and ids and location_stack(child, path, base):
            # 판 위에 쌓아 둔 장소 묶음(같은 장소의 판본들): 모두 그 칸에 적는다 — 탁자가 하나를 골라 놓고 나머지는 따로 둔다.
            position = memory[child['GUID']]['pos']
            placed.extend((code, position['x'], position['z']) for code in ids)
        else:
            result['aside'].extend(ids)
    result['start'] = grid(placed)
    return [reference for reference in references if reference], result


# 12-09 「돌아온 …」 상자의 시나리오는 본편과 같은 참조 카드 번호를 달고 있어, 같은 열쇠에 적으면 본편 배치를 덮어썼다.
# 「돌아온」 상자의 것은 열쇠 앞에 return: 을 붙여 따로 둔다(탁자의 「돌아온 판」이 이것을 편다).
RETURN_FOLDER = 'Return to'
RETURN_KEY = 'return:'


def scenario_key(reference, path):
    return (RETURN_KEY if RETURN_FOLDER in path else '') + reference


def scan(root, folders, sheets):
    images, locations, scenarios = {}, {}, {}
    for folder in folders:
        base = os.path.join(root, 'decomposed', folder)
        for path in glob.glob(os.path.join(base, '**', '*.json'), recursive=True):
            try:
                obj = load(path)
            except ValueError:
                continue
            if not isinstance(obj, dict):
                continue
            pack_base = os.path.join(base, os.path.relpath(path, base).split(os.sep)[0])
            notes = notes_of(obj, pack_base)
            if obj.get('Name') in ('Card', 'CardCustom') and notes.get('id'):
                image = image_of(obj, sheets)
                if image:
                    images.setdefault(notes['id'], image)
                if notes.get('locationFront') or notes.get('locationBack'):
                    sides = [notes.get('locationFront') or {}, notes.get('locationBack') or {}]
                    locations[notes['id']] = [[side.get('icons', ''), side.get('connections', '')] for side in sides]
            elif notes.get('type') == 'ScenarioBox':
                # 참조 카드가 둘인 상자(바위에 새겨져 있나니)는 두 번호 모두에 같은 구성을 적는다.
                references, scenario = scenario_of(obj, path, pack_base)
                for reference in references:
                    scenarios[scenario_key(reference, path)] = scenario
    return images, locations, scenarios


def main():
    root = sys.argv[1]
    out = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'data', 'sced.json')
    sheets = Sheets()
    images, locations, scenarios = scan(root, ['campaign', 'scenario', 'playercards'], sheets)
    korean = {}
    for folder in sorted(os.listdir(os.path.join(root, 'decomposed', 'language-pack'))):
        if folder.startswith('Korean'):
            korean.update(scan(root, [os.path.join('language-pack', folder)], sheets)[0])
    data = {'sheets': sheets.rows, 'img': images, 'imgKo': korean, 'loc': locations, 'scen': scenarios}
    with open(out, 'w', encoding='utf-8') as handle:
        json.dump(data, handle, ensure_ascii=False, separators=(',', ':'))
    print(out, round(os.path.getsize(out) / 1024), 'KB', {key: len(value) for key, value in data.items()})


main()
