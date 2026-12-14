"""TTS 모드 SCED 의 캠페인 기록지를 뽑아 data/logs.json 을 만든다.

쓰는 법: python -I tools/build_logs.py <SCED-downloads 폴더>
12-09 망령 「기록지는 tts 쪽 거 제대로 옮겨옴?」 → 「다 해」.
SCED 의 기록지는 인쇄된 기록지 그림 한 장 위에 체크 칸 · 수치 칸 · 글 칸을 자리 맞춰 얹은 것이다. 그 그림 주소와 칸의 자리 · 이름(스크립트의 주석)을 옮긴다.
자리(x, z)는 TTS 타일의 안쪽 좌표 그대로 적는다 — 화면 비율로 바꾸는 것은 js/logsheet.js 가 한다.

그림이 정사각형이 아닌 기록지는 tools/log_sizes.json 에 그림 크기 [폭, 높이]를 적어 둔다(칸 자리가 그림 비율을 따른다).

만드는 것: [{ id, name, script, image, shape?('token'), size?([폭, 높이]), kinds: { checkbox: [{x, z, label}], counter: [...], textbox: [{x, z, width, rows, label}] } }]
"""
import glob
import json
import os
import re
import sys

# 다른 언어로 옮긴 기록지 폴더(같은 기록지의 번역판)는 뺀다.
SKIP_FOLDER = 'localization/'
REQUIRE = re.compile(r'require\("([^"]*CampaignLog[^"]*)"\)')
SECTIONS = ('checkbox', 'counter', 'textbox')
NUMBER = r'(-?\d+(?:\.\d+)?)'
POSITION = re.compile(r'pos\s*=\s*\{\s*' + NUMBER + r'\s*,\s*' + NUMBER + r'\s*,\s*' + NUMBER)
# 12-14 (전부 검토 — 기록지 42장 칸 자리 대조): 기록지 오브젝트가 타일이 아니라 토큰(Custom_Token)이면 안쪽 좌표의 폭이 다르다(그림 비율을 따른다).
# 타일은 적지 않고, 토큰만 'shape': 'token' — 화면 비율로 바꾸는 것은 js/logsheet.js 의 표 SHAPES.
SHAPES = {'Custom_Token': 'token'}
FIELD = {'width': re.compile(r'width\s*=\s*' + NUMBER), 'rows': re.compile(r'rows\s*=\s*' + NUMBER)}


def load(path):
    with open(path, encoding='utf-8') as handle:
        return json.load(handle)


def block(text, start):
    """start 자리의 { 부터 짝이 맞는 } 까지."""
    depth = 0
    for index in range(start, len(text)):
        if text[index] == '{':
            depth += 1
        elif text[index] == '}':
            depth -= 1
            if depth == 0:
                return text[start : index + 1]
    return ''


def entries(section):
    """묶음 안의 칸들. 칸 바로 위 주석(-- …)이 그 칸의 이름이다."""
    found = []
    label = ''
    index = 1
    while index < len(section) - 1:
        if section.startswith('--', index):
            end = section.find('\n', index)
            label = section[index + 2 : end].strip()
            index = end
        elif section[index] == '{':
            body = block(section, index)
            position = POSITION.search(body)
            if position:
                entry = {'x': float(position.group(1)), 'z': float(position.group(3)), 'label': label}
                for name, pattern in FIELD.items():
                    match = pattern.search(body)
                    if match:
                        entry[name] = float(match.group(1))
                found.append(entry)
            label = ''
            index += max(1, len(body))
        else:
            index += 1
    return found


def parse_script(path):
    text = open(path, encoding='utf-8').read()
    start = text.find('defaultButtonData')
    data = block(text, text.find('{', start)) if start >= 0 else ''
    kinds = {}
    for name in SECTIONS:
        match = re.search(name + r'\s*=\s*\{', data)
        kinds[name] = entries(block(data, match.end() - 1)) if match else []
    return kinds


def log_objects(obj):
    """오브젝트와 그 안의 다른 면(States)들."""
    yield obj
    for state in (obj.get('States') or {}).values():
        if isinstance(state, dict):
            yield state


def main():
    downloads = sys.argv[1]
    logs = {}
    for path in sorted(glob.glob(os.path.join(downloads, 'decomposed', '**', '*.json'), recursive=True)):
        try:
            top = load(path)
        except ValueError:
            continue
        for obj in log_objects(top) if isinstance(top, dict) else []:
            side = path[:-5] + '.ttslua'
            script = obj.get('LuaScript') or (open(side, encoding='utf-8').read() if os.path.exists(side) else '')
            match = REQUIRE.search(script)
            source = os.path.join(downloads, 'src', match.group(1) + '.ttslua') if match else ''
            image = (obj.get('CustomImage') or {}).get('ImageURL')
            if not match or not image or not os.path.exists(source) or match.group(1) in logs or match.group(1).startswith(SKIP_FOLDER):
                continue
            kinds = parse_script(source)
            if any(kinds.values()):
                logs[match.group(1)] = {'id': match.group(1), 'name': obj.get('Nickname') or match.group(1), 'image': image, 'kinds': kinds}
                if obj.get('Name') in SHAPES:
                    logs[match.group(1)]['shape'] = SHAPES[obj.get('Name')]
    here = os.path.dirname(os.path.abspath(__file__))
    sizes = load(os.path.join(here, 'log_sizes.json'))
    for key, log in logs.items():
        if key in sizes:
            log['size'] = sizes[key]
    target = os.path.join(here, '..', 'data', 'logs.json')
    with open(target, 'w', encoding='utf-8') as handle:
        json.dump(list(logs.values()), handle, ensure_ascii=False, separators=(',', ':'))
    print('logs', len(logs), sum(len(v) for log in logs.values() for v in log['kinds'].values()), '칸')


if __name__ == '__main__':
    main()
