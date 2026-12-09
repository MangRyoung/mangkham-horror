"""한국어 본문 덧붙임(data/kotext.json)을 만든다.

    python -I tools/build_text.py

공식 자료(arkhamdb-json-data)의 한국어 번역은 조우 카드의 이름만 있고 본문이 거의 없다.
그래서 한국어판 카드 그림에 적힌 본문을 `tools/text_manual.json`(카드 번호 → text · back_text)에 손으로 옮겨 적고,
이 도구가 같은 카드의 다른 판(영어 이름과 영어 본문이 같은 카드)에도 같은 글을 넣어 준다.
화면은 `js/data.js` 가 조우 카드를 읽을 때 본문이 영어인 카드에만 덮어쓴다.
"""

import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KEYS = ['text', 'back_text']


def load(path):
    with open(path, encoding='utf-8') as handle:
        return json.load(handle)


def twin_key(card):
    return (card.get('name_en') or card.get('name'), card.get('text'), card.get('back_text'))


def main():
    manual = load(os.path.join(ROOT, 'tools', 'text_manual.json'))
    cards = load(os.path.join(ROOT, 'data', 'encounter.json'))
    by_code = {card['code']: card for card in cards}
    out = {}
    for code, entry in manual.items():
        if code not in by_code:
            raise SystemExit('모르는 카드 번호: ' + code)
        for card in cards:
            if twin_key(card) == twin_key(by_code[code]):
                out[card['code']] = {key: entry[key] for key in KEYS if entry.get(key)}
    path = os.path.join(ROOT, 'data', 'kotext.json')
    with open(path, 'w', encoding='utf-8') as handle:
        json.dump(dict(sorted(out.items())), handle, ensure_ascii=False, separators=(',', ':'))
    print(path, len(manual), '장 적음 →', len(out), '장')


if __name__ == '__main__':
    main()
