"""ArkhamDB 공개 데이터(Kamalisk/arkhamdb-json-data)를 망캄호러 data/ 로 옮긴다.

쓰는 법: python tools/build_data.py <arkhamdb-json-data 폴더>
한국어 번역이 있으면 name · text 등에 한국어를 넣고, 영어 원문은 *_en 칸에 남긴다.
"""
import glob
import json
import os
import re
import sys

TEXT_KEYS = ['name', 'subname', 'text', 'traits', 'flavor', 'back_name', 'back_text', 'back_flavor', 'back_traits', 'back_subname', 'customization_text', 'customization_change', 'slot']
KEEP_EN = ['name', 'text', 'back_text', 'traits']
DROP = ['illustrator', 'back_illustrator', 'errata_date', 'octgn_id']


HANGUL = re.compile('[가-힣]')


def is_english_leftover(key, value):
    """번역 파일에 영어가 그대로 남은 칸(글 · 플레이버)은 번역으로 치지 않는다. 이름 · 특성은 영어 고유 명사일 수 있어 그대로 받는다."""
    return key in ('text', 'back_text', 'flavor', 'back_flavor') and len(value) > 12 and not HANGUL.search(value)


def load(path):
    with open(path, encoding='utf-8') as handle:
        return json.load(handle)


def read_packs(root):
    cards = {}
    for path in sorted(glob.glob(os.path.join(root, 'pack', '**', '*.json'), recursive=True)):
        for card in load(path):
            cards[card['code']] = card
    return cards


def read_korean(root):
    korean = {}
    for path in glob.glob(os.path.join(root, 'translations', 'ko', 'pack', '**', '*.json'), recursive=True):
        for card in load(path):
            korean[card['code']] = card
    return korean


def resolve_duplicates(cards):
    """duplicate_of 카드는 원본의 칸을 물려받는다(자기 칸이 우선)."""
    for card in cards.values():
        origin = cards.get(card.get('duplicate_of'))
        if origin:
            for key, value in origin.items():
                card.setdefault(key, value)


def merge_korean(card, korean, cards):
    translated = korean.get(card['code']) or korean.get(card.get('duplicate_of')) or {}
    card['ko'] = bool(translated.get('name'))
    for key in TEXT_KEYS:
        if key in translated and translated[key] and not is_english_leftover(key, translated[key]):
            if key in KEEP_EN and key in card:
                card[key + '_en'] = card[key]
            card[key] = translated[key]
    for key in DROP:
        card.pop(key, None)
    for key in ['flavor', 'back_flavor']:
        if key in card and not HANGUL.search(card[key]):
            card.pop(key)
    card['ko_text'] = not card.get('text') or bool(HANGUL.search(card['text']))


def named_table(root, name):
    table = {row['code']: row for row in load(os.path.join(root, name))}
    path = os.path.join(root, 'translations', 'ko', name)
    if os.path.exists(path):
        for row in load(path):
            if row['code'] in table and row.get('name'):
                table[row['code']]['name_en'] = table[row['code']]['name']
                table[row['code']]['name'] = row['name']
    return table


def latest_taboo(root):
    """가장 새 금기 목록 하나만 싣는다. 카드 번호 → 바뀌는 칸(경험치 증감 · 글 · 장수 제한)."""
    newest = sorted(load(os.path.join(root, 'taboos.json')), key=lambda row: row['date_start'])[-1]
    cards = newest['cards'] if isinstance(newest['cards'], list) else json.loads(newest['cards'])
    kept = {}
    for entry in cards:
        kept[entry['code']] = {key: entry[key] for key in ('xp', 'text', 'deck_limit', 'exceptional') if key in entry}
    return {'code': newest['code'], 'date': newest['date_start'], 'cards': kept}


# 12-17 01:44 망령 「DB에 금기 버전이랑 적용 되어있는지」 → 「바로 넣기」: 원본 자료(ArkhamDB taboos.json)에 아직 없는 금기 목록(그리무아르 1.2 — 2장 카드)은
# tools/taboo_manual.json 에 적어 meta 의 tabooExtra 로 싣는다(공식 목록 taboo 와 따로 — 다루는 카드가 겹치지 않는다).
# 원본 폴더 없이 이것만 다시 넣을 때: python -I tools/build_data.py --taboo
def extra_taboo():
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'taboo_manual.json')
    return load(path) if os.path.exists(path) else None


def dump(path, value):
    with open(path, 'w', encoding='utf-8') as handle:
        handle.write(json.dumps(value, ensure_ascii=False, separators=(',', ':')).replace('햄록', '헴록'))
    print(path, round(os.path.getsize(path) / 1024), 'KB')


def main():
    out = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'data')
    if sys.argv[1] == '--taboo':
        meta = load(os.path.join(out, 'meta.json'))
        meta['tabooExtra'] = extra_taboo()
        dump(os.path.join(out, 'meta.json'), meta)
        return
    root = sys.argv[1]
    cards = read_packs(root)
    korean = read_korean(root)
    resolve_duplicates(cards)
    for card in cards.values():
        merge_korean(card, korean, cards)
    ordered = sorted(cards.values(), key=lambda card: card['code'])
    player = [card for card in ordered if not card.get('encounter_code')]
    encounter = [card for card in ordered if card.get('encounter_code')]
    meta = {name: named_table(root, name + '.json') for name in ['packs', 'cycles', 'encounters', 'types', 'factions', 'subtypes']}
    meta['taboo'] = latest_taboo(root)
    meta['tabooExtra'] = extra_taboo()
    meta['count'] = {'player': len(player), 'encounter': len(encounter), 'korean': sum(1 for card in ordered if card['ko']), 'english_text': sum(1 for card in ordered if not card['ko_text'])}
    dump(os.path.join(out, 'player.json'), player)
    dump(os.path.join(out, 'encounter.json'), encounter)
    dump(os.path.join(out, 'meta.json'), meta)


main()
