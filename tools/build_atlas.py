"""진홍색 열쇠의 세계지도 자료 — data/atlas.json (그리는 것은 js/atlas.js).

    python -I tools/build_atlas.py <arkham-cards-data 폴더> <world-atlas 의 land-110m.json>

12-23 02:01 망령 「진홍빛 열쇠 세계지도 탐사랑 게임 진행 북, 그리고 날짜 처리, 그에 관련된 시나리오 처리 되있어?」 · 02:10 「ui도 이쁘게 잘 해놓고」:
도시의 자리 · 길 · 기밀문서는 Arkham Cards 앱의 자료(campaign.json 의 map)에서, 뭍의 모양은 Natural Earth(공용 저작물 — npm world-atlas)에서 읽어 도시 자리에 맞춘다.
도시는 { x, y, name, region, file, kind(open | locked | side), hidden, left, to(이어진 곳), scene(data/story/tskc.json 의 장면), dossier: [{ title, lock, text }] }.
"""
import glob
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'tools'))
from build_guide import korean, load, share_words  # noqa: E402
from build_story import plain_tags, words_of  # noqa: E402

FOLDER = 'campaigns/tskc'
START = 'london'
SIDE = '$side_scenario'
# 이름을 점 아래에 적는 도시 — 오른쪽에는 이웃 도시의 점이 있다.
NAME_BELOW = {'rome'}
KINDS = {'standard': 'open', 'locked': 'locked', 'side': 'side'}
# 앱 지도의 눈금(도시 서른다섯 곳의 경위도로 맞춘 값): x = 경도 × 5.13 + 875, y = 486 − 위도 × 6.14.
X_SCALE, X_ZERO, Y_SCALE, Y_ZERO = 5.1324, 875.1, -6.1405, 485.8
WORLD = 360 * X_SCALE
# 화면에 보일 자리(왼쪽 위 · 폭 · 높이). 남극은 갈 곳이 없어 뺀다.
VIEW = [90, 52, 1690, 716]
SOUTH_END = -60
# 바다 · 땅 이름은 몇 개만 — 도시 이름과 겹치지 않는 자리(직접 고른 값).
WORDS = [['북아메리카', 330, 180, 'land'], ['남아메리카', 540, 570, 'land'], ['아프리카', 945, 395, 'land'], ['아시아', 1250, 200, 'land'],
         ['오스트레일리아', 1565, 640, 'land'], ['대서양', 740, 400, 'sea'], ['인도양', 1240, 600, 'sea'], ['태평양', 230, 560, 'sea'], ['태평양', 1690, 400, 'sea']]


def arcs_of(topology):
    (sx, sy), (tx, ty) = topology['transform']['scale'], topology['transform']['translate']
    made = []
    for arc in topology['arcs']:
        x = y = 0
        points = []
        for dx, dy in arc:
            x, y = x + dx, y + dy
            points.append((x * sx + tx, y * sy + ty))
        made.append(points)
    return made


def rings_of(topology):
    arcs = arcs_of(topology)
    for shape in topology['objects']['land']['geometries']:
        polygons = shape['arcs'] if shape['type'] == 'MultiPolygon' else [shape['arcs']]
        for polygon in polygons:
            for ring in polygon:
                points = []
                for index in ring:
                    arc = arcs[index] if index >= 0 else arcs[~index][::-1]
                    points += arc[1:] if points else arc
                yield points


def unwrapped(points):
    """날짜 변경선을 넘는 섬(피지 · 추코트카)이 지도를 가로지르는 줄이 되지 않게 경도를 이어 붙인다."""
    made, turn = [], 0
    for at, (lon, lat) in enumerate(points):
        step = lon - points[at - 1][0] if at else 0
        turn += -360 if step > 180 else 360 if step < -180 else 0
        made.append((lon + turn, lat))
    return made


def ring_path(points, shift):
    placed = [(round(lon * X_SCALE + X_ZERO + shift), round(lat * Y_SCALE + Y_ZERO)) for lon, lat in points]
    if max(x for x, _ in placed) < VIEW[0] or min(x for x, _ in placed) > VIEW[0] + VIEW[2]:
        return ''
    kept = [point for at, point in enumerate(placed) if not at or point != placed[at - 1]]
    steps = [f'{x - kept[at][0]},{y - kept[at][1]}' for at, (x, y) in enumerate(kept[1:])]
    return f'M{kept[0][0]},{kept[0][1]}l{" ".join(steps)}z' if len(kept) > 3 else ''


def land_path(topology):
    rings = [unwrapped(ring) for ring in rings_of(topology) if max(lat for _, lat in ring) > SOUTH_END]
    return ''.join(ring_path(ring, shift) for shift in (-WORLD, 0, WORLD) for ring in rings)


def unlocked_dossiers(source):
    """막간 · 결말에서 열어 주는 기밀문서의 열쇠만 잠긴 것으로 친다(앵커리지의 것은 캠페인을 시작할 때 열린다 — campaign.json)."""
    found = set()

    def walk(node):
        if isinstance(node, list):
            [walk(item) for item in node]
        elif isinstance(node, dict):
            if node.get('setting') == 'unlock_dossier':
                found.add(node.get('value'))
            [walk(item) for item in node.values()]

    for path in glob.glob(os.path.join(source, FOLDER, '*.json')):
        if os.path.basename(path) != 'campaign.json':
            walk(load(path))
    return found


def dossier_rows(place, words, locks):
    said = lambda text: plain_tags(korean(text, words) or text or '')
    rows = []
    for file in place.get('dossier') or []:
        text = '\n'.join(said(entry.get('text')) for entry in file['entries'] if entry.get('text'))
        row = {'title': said(file['title']), 'text': text}
        if file.get('locked') in locks:
            row['lock'] = file['locked']
        rows.append(row)
    return rows


def place_row(place, words, locks):
    details = place.get('details') or {}
    regions = [korean(details[key]['name'], words) or details[key]['name'] for key in ('region', 'country') if key in details]
    row = {
        'x': place['x'],
        'y': place['y'],
        'name': korean(place['name'], words) or place['name'],
        'region': ' · '.join(regions),
        'kind': KINDS[place.get('status') or 'standard'],
        'to': [other if isinstance(other, str) else other['id'] for other in place['connections']],
        'dossier': dossier_rows(place, words, locks),
    }
    file_name = korean(place.get('file_name'), words) or place.get('file_name')
    more = {'file': file_name, 'left': place.get('direction') == 'left', 'low': place['id'] in NAME_BELOW, 'hidden': place.get('hidden'), 'scene': '' if place.get('scenario') == SIDE else place.get('scenario')}
    row.update({key: value for key, value in more.items() if value})
    return row


def main():
    source, land = sys.argv[1], sys.argv[2]
    share_words(source)
    words = words_of(source, FOLDER)
    locks = unlocked_dossiers(source)
    places = load(os.path.join(source, FOLDER, 'campaign.json'))['map']['locations']
    made = {'view': VIEW, 'world': round(WORLD), 'start': START, 'words': WORDS, 'land': land_path(load(land)), 'places': {place['id']: place_row(place, words, locks) for place in places}}
    with open(os.path.join(ROOT, 'data', 'atlas.json'), 'w', encoding='utf-8') as handle:
        json.dump(made, handle, ensure_ascii=False, separators=(',', ':'))
    print('도시', len(places), '· 뭍', len(made['land']), '자')


if __name__ == '__main__':
    main()
