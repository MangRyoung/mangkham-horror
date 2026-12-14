"""시나리오 결말마다 할 일(data/resolutions.json)을 만든다.

    python -I tools/build_resolutions.py <arkham-cards-data 폴더>

12-14 망령 「시나리오마다 있는 선택지들은 자동화 다 되있어?」 → 「계속 계속 해」: 결말을 고른 뒤의 일(기록지에 적을 것 · 보너스 경험치 · 외상 · 얻는 카드)이 손이었다.
Arkham Cards 앱의 캠페인 자료(zzorba/arkham-cards-data)에 결말마다의 차례가 구조로 실려 있고, 한국어 번역(i18n/ko — 번역: 푸른이 님 등)도 있다.
결말의 이야기 글은 옮기지 않는다(12-09 망령 「효과 글만」) — 차례 가운데 효과가 달린 것만 옮긴다.

결말마다 줄의 목록: 종류 xp(보너스 경험치) · trauma(외상) · log(기록지에 적을 것) · bag(혼돈 주머니) · card(카드 얻기 · 빼기) · text(그 밖 — 글대로).
who 가 all · lead 이고 수가 정해진 xp · trauma 는 탁자의 끝내기 창이 정산 칸에 미리 넣는다(고칠 수 있다). 조건 · 선택이 낀 차례가 있으면 more(안내서를 마저 본다).
한국어 번역이 없는 글은 싣지 않고 more 로만 알린다.

갈림(기록지에 X 가 있으면 · 누가 쓰러졌으면) · 고르기는 물음 줄 ask 로 싣는다 — { kind: 'ask', id, text, options: [{ label, lines, more }] }, 답은 끝내기 창에서 사람이 누른다.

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


def effects_lines(step, effects, words):
    """효과들 → 줄들과 「글을 못 실었나」."""
    lines, more = [], False
    for effect in effects:
        made, missed = effect_lines(step, effect, words)
        lines += [line for line in made if line not in lines]
        more = more or missed
    # 그 차례의 글이 줄로 실렸으면 같은 차례의 「기록지」 줄은 그 글이 이미 말한다 — 화면에는 겹쳐 보이지 않게 표시해 둔다(said — 진행 기록에는 넣는다).
    if any(line['kind'] in SAID_BY for line in lines):
        lines = [dict(line, said=True) if line['kind'] == 'log' else line for line in lines]
    return lines, more


# 12-14 망령 「계 속 계 속 해」(갈리는 결말): 갈림(branch) · 고르기(choose_one)를 물음으로 싣는다 — 물음 글과 선택지 글이 한국어로 있을 때만.
# 물음 = { kind: 'ask', id, text, options: [{ label, lines, more }] }. 탁자는 답을 고르지 않는다 — 끝내기 창에서 사람이 누른 답의 줄만 편다.
YES, NO = '예', '아니요'
# 앱이 속으로만 쓰는 기록지 묶음(글이 「더미」 같은 자리 표시) — 물음으로 쓰지 않는다.
APP_SECTIONS = ('hidden',)
LOG_QUESTION = '기록지에 「{}」(이)라고 적혀 있나요?'
PICK_ONE = '하나를 골라 주세요.'
MAX_DEPTH = 4


class Reader:
    """시나리오 하나의 결말 차례를 줄로 읽는다."""

    def __init__(self, scenario, words, entries):
        self.by_id = {step.get('id'): step for step in scenario['steps']}
        self.by_resolution = {resolution.get('id'): resolution for resolution in scenario.get('resolutions') or []}
        self.words = words
        self.entries = entries

    def option(self, label, source, seen, depth):
        """선택지 하나: 그 선택지의 효과와 차례들."""
        lines, more = effects_lines({}, source.get('effects') or [], self.words)
        inner, missed = self.walk(list(source.get('steps') or []), seen, depth + 1)
        return {'label': label, 'lines': lines + inner, 'more': more or missed}

    def branch_question(self, step):
        """갈림의 물음 글: 차례의 글, 없으면 기록지 항목의 글로 지은 물음. 못 지으면 빈 글."""
        condition = step.get('condition') or {}
        own = korean(step.get('text'), self.words)
        entry = self.entries.get((condition.get('section'), condition.get('id'))) if condition.get('type') == 'campaign_log' else ''
        return own or (LOG_QUESTION.format(entry) if entry else '')

    def ask_branch(self, step, seen, depth):
        condition = step.get('condition') or {}
        options = condition.get('options') or []
        text = self.branch_question(step)
        if not text or depth >= MAX_DEPTH or not options or any('boolCondition' not in option for option in options) or condition.get('default_option'):
            return None
        by_answer = {option['boolCondition']: option for option in options}
        made = [self.option(label, by_answer.get(answer) or {}, seen, depth) for answer, label in ((True, YES), (False, NO))]
        return {'kind': 'ask', 'id': step['id'], 'text': text, 'options': made}

    def ask_choice(self, step, seen, depth):
        choices = (step.get('input') or {}).get('choices') or []
        labels = [korean(choice.get('text'), self.words) for choice in choices]
        if depth >= MAX_DEPTH or not choices or not all(labels) or any(choice.get('condition') for choice in choices):
            return None
        if len(choices) == 1:
            return {'kind': 'ask', 'id': step['id'], 'text': labels[0], 'options': [self.option(YES, choices[0], seen, depth), {'label': NO, 'lines': [], 'more': False}]}
        text = korean(step.get('text'), self.words) or PICK_ONE
        return {'kind': 'ask', 'id': step['id'], 'text': text, 'options': [self.option(label, choice, seen, depth) for label, choice in zip(labels, choices)]}

    def step(self, step, seen, depth):
        """차례 하나 → 줄들과 「마저 봐야 하나」."""
        kind = step.get('type')
        input_kind = (step.get('input') or {}).get('type')
        if kind in ('story', 'border') or input_kind in QUIET_INPUTS:
            return [], False
        asked = self.ask_branch(step, seen, depth) if kind == 'branch' else self.ask_choice(step, seen, depth) if input_kind == 'choose_one' else None
        if asked:
            # 어느 답에도 줄이 없는 물음은 묻지 않는다(앱 안쪽 표시만 바꾸는 갈림) — 못 읽은 것이 있었으면 그것만 알린다.
            return ([asked], False) if any(option['lines'] for option in asked['options']) else ([], any(option['more'] for option in asked['options']))
        effects = (step.get('effects') or []) + ((step.get('input') or {}).get('effects') or [] if input_kind == 'counter' else [])
        if kind and not effects:
            return [], True
        return effects_lines(step, effects, self.words)

    def walk(self, waiting, seen, depth=0):
        lines, more = [], False
        while waiting:
            step = self.by_id.get(waiting.pop(0))
            if not step:
                continue
            # 「결말 1 로 간다」 차례: 그 결말의 차례를 이어서 한다(같은 결말로 돌아오지 않게 한 번만).
            if step.get('type') == 'resolution':
                if step.get('resolution') not in seen:
                    waiting = list((self.by_resolution.get(step.get('resolution')) or {}).get('steps') or []) + waiting
                    seen = seen | {step.get('resolution')}
                continue
            made, missed = self.step(step, seen, depth)
            lines += [line for line in made if line not in lines]
            more = more or missed
            # 종류 없는 차례가 품은 차례들은 이어서 한다(묶음).
            waiting = ([inner for inner in (step.get('steps') or []) if isinstance(inner, str)] if not step.get('type') else []) + waiting
        return lines, more


def resolution_name(resolution):
    found = RESOLUTION_ID.match(resolution.get('id') or '')
    return '결말 ' + found.group(1) if found else '결말 없음' if resolution.get('id') == 'no_resolution' else ''


def log_entries(scenarios, words):
    """(기록지 묶음, 항목) → 한국어 글. 그 캠페인의 모든 시나리오에서 기록지에 적는 효과를 모은다."""
    found = {}

    def gather(node):
        if isinstance(node, dict):
            if node.get('type') == 'campaign_log' and node.get('text') and 'options' not in node and node.get('section') not in APP_SECTIONS:
                made = korean(node['text'], words)
                if made:
                    found[(node.get('section'), node.get('id'))] = made
            for value in node.values():
                gather(value)
        elif isinstance(node, list):
            for value in node:
                gather(value)

    gather(scenarios)
    return found


def scenario_resolutions(scenario, words, entries):
    reader = Reader(scenario, words, entries)
    out = []
    for resolution in scenario.get('resolutions') or []:
        name = resolution_name(resolution)
        if name:
            lines, more = reader.walk(list(resolution.get('steps') or []), {resolution['id']})
            out.append({'id': resolution['id'], 'name': name, 'lines': lines, 'more': more})
    return out


# 12-14 망령 「계 속 계 속 해」(펴기 전 질문 늘리기): 준비 차례의 갈림(기록지에 X 가 있으면 …) 가운데 예 · 아니요로 갈리고 할 일의 글이 한국어로 있는 것을
# 「질문」 줄과 답에 따른 「알림」 줄로 옮긴다(tools/setup_questions.json — build_auto.py 가 질문 줄이 하나도 없는 시나리오에만 얹는다).
# 탁자는 그 일을 대신 하지 않는다 — 펴고 나면 기록에 「알림 — …」으로 뜨고 사람이 한다. 이야기 글(story)은 옮기지 않는다.
ASK_KEY = '준비{}'
# 답은 「아니요」가 먼저다 — 펴기 창은 첫 답을 골라 둔 채 열리는데, 기록지 없이 한 판만 할 때는 적힌 것이 없는 쪽이 맞다.
SETUP_QUESTION = '질문 {}: {} = ' + NO + '|' + YES
SETUP_NOTICE = '[{}={}] 알림: {}'
LOG_ASK = '기록지 — 「{}」(이)라고 적혀 있나요?'
MARKS = ((re.compile(r'<[^>]+>'), ''), (re.compile(r'\[\[([^\]]+)\]\]'), r'\1'), (re.compile(r'\[per_investigator\]'), '(조사자당)'), (re.compile(r'\s*=\s*'), ' — '), (re.compile(r'\s+'), ' '))


# 답에 따른 할 일 가운데 꼴이 정해진 한 문장은 알림 대신 세팅 일로 싣는다(탁자가 한다) — 첫 주요사건에 파멸 놓기 · 모두의 시작 장소.
SETUP_DOOM = re.compile(r'^(?:Add|Place) (\d+) doom (?:to|on) agenda 1a\.$')
SETUP_BEGINS = re.compile(r'^Each investigator begins play (?:at|in) (?:the )?([^.(<]+?)\.$')
SETUP_STEP = '[{}={}] 세팅: {}'


def setup_step(text, places):
    """영어 글 한 문장 → 세팅 일(못 읽으면 빈 글)."""
    doom = SETUP_DOOM.match(text or '')
    begins = SETUP_BEGINS.match(text or '')
    if doom:
        return '주요사건 파멸 +' + doom.group(1)
    place = places.get(begins.group(1).lower().replace('’', "'")) if begins else None
    return '조사자 이동 ' + place if place else ''


def plain_words(text):
    for pattern, made in MARKS:
        text = pattern.sub(made, text)
    return text.strip()


def setup_questions(scenario, words, entries, places):
    by_id = {step.get('id'): step for step in scenario['steps']}
    asked = {}
    for step_id in scenario.get('setup') or []:
        step = by_id.get(step_id) or {}
        condition = step.get('condition') or {}
        options = condition.get('options') or []
        entry = entries.get((condition.get('section'), condition.get('id'))) if condition.get('type') == 'campaign_log' else ''
        question = plain_words(korean(step.get('text'), words)) or (LOG_ASK.format(plain_words(entry)) if entry else '')
        if step.get('type') != 'branch' or not question or not options or any('boolCondition' not in option for option in options):
            continue
        for option in options:
            does = [by_id.get(inner) or {} for inner in option.get('steps') or [] if isinstance(inner, str)]
            answer = YES if option['boolCondition'] else NO
            for inner in does:
                step = setup_step(inner.get('text'), places)
                text = plain_words(korean(inner.get('text'), words))
                if not inner.get('type') and (step or text):
                    asked.setdefault(question, []).append((answer, step, text))
    lines = []
    for index, (question, notices) in enumerate((question, notices) for question, notices in asked.items() if notices):
        key = ASK_KEY.format(index + 1)
        lines.append(SETUP_QUESTION.format(key, question))
        lines += [SETUP_STEP.format(key, answer, step) if step else SETUP_NOTICE.format(key, answer, text) for answer, step, text in notices]
    return lines


def place_names(cards, encounter):
    """그 시나리오 세트의 장소 이름(영어, the 뗀 소문자) → 번호. 같은 이름이 둘이면 뺀다."""
    names = {}
    for card in cards:
        if card.get('type_code') == 'location' and card.get('encounter_code') == encounter:
            name = re.sub(r'^the ', '', (card.get('name_en') or '').lower())
            names[name] = None if name in names else card['code']
    return {name: code for name, code in names.items() if code}


def main():
    source = sys.argv[1]
    cards = load(os.path.join(ROOT, 'data', 'encounter.json'))
    references, by_name = {}, {}
    for card in cards:
        if card.get('type_code') == 'scenario':
            references.setdefault(card.get('encounter_code'), []).append(card['code'])
            by_name[(card.get('name_en') or '').lower()] = card.get('encounter_code')
    out, campaign_entries, questions = {}, {}, {}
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
        if folder not in campaign_entries:
            together = [load(other) for other in sorted(glob.glob(os.path.join(source, folder, '*.json')))]
            campaign_entries[folder] = log_entries(together, words)
        made = scenario_resolutions(scenario, words, campaign_entries[folder])
        asked = setup_questions(scenario, words, campaign_entries[folder], place_names(cards, key))
        for reference in references[key] if asked else []:
            questions[reference] = asked
        if any(resolution['lines'] for resolution in made):
            for reference in references[key]:
                out[reference] = made
    target = os.path.join(ROOT, 'data', 'resolutions.json')
    with open(target, 'w', encoding='utf-8') as handle:
        json.dump(out, handle, ensure_ascii=False, separators=(',', ':'), sort_keys=True)
    with open(os.path.join(ROOT, 'tools', 'setup_questions.json'), 'w', encoding='utf-8') as handle:
        json.dump(questions, handle, ensure_ascii=False, indent=2, sort_keys=True)
        handle.write('\n')
    print('펴기 전 질문', len(questions), '시나리오', sum(1 for lines in questions.values() for line in lines if line.startswith('질문 ')), '개')
    every = [resolution for made in out.values() for resolution in made]
    print('시나리오', len(out), '결말', len(every), '줄', sum(count_lines(r['lines']) for r in every), '물음', sum(count_lines(r['lines'], 'ask') for r in every))
    print('마저 봐야 하는 결말(맨 위 줄에서)', sum(1 for r in every if r['more']))


def count_lines(lines, kind=''):
    inner = sum(count_lines(option['lines'], kind) for line in lines if line['kind'] == 'ask' for option in line['options'])
    return inner + sum(1 for line in lines if not kind or line['kind'] == kind)


if __name__ == '__main__':
    main()
