"""Arkham Cards 앱의 캠페인 자료(zzorba/arkham-cards-data)에서 안내서의 내용을 옮긴다 — 한 번에 만든다.

    python -I tools/build_guide.py <arkham-cards-data 폴더>

12-14 망령 「할 거 계속 해」 · 「계속 계속 해」 · 「품이 드는거 전부 다 해」로 하나씩 늘린 것을 한 도구로 모았다(같은 자료 · 같은 시나리오 맞추기).

1. tools/starts.json — 시나리오마다 조사자가 시작하는 장소 { 참조 카드 번호: 장소 카드 번호 }.
   조건 없이 늘 하는 준비 차례(setup 목록 · 그 묶음 안)의 「Each investigator begins play at <장소>.」 한 문장만 읽는다. 갈리는 것은 읽지 않는다.
2. tools/layouts.json — 배치 그림(location_setup)을 「세팅: 장소 놓기 <카드> @ 줄,칸」 줄로. 본편 폴더 · 배치가 하나뿐 · 판(a · b)이나 겹친 번호가 없는 것만.
3. tools/setup_questions.json — 준비 차례의 갈림(기록지에 X 가 있으면 …)을 「질문」 줄과 답에 따른 「알림」(꼴이 정해진 한 문장은 「세팅」) 줄로.
4. tools/setup_bags.json(준비의 혼돈 주머니) · tools/layout_grids.json(배치 그림의 칸) · data/logbook.json(기록지의 칸).
   1 ~ 3 과 setup_bags · layout_grids 는 tools/build_auto.py 가 data/auto.json 에 얹는다(이미 그 줄이 있는 시나리오는 그대로).

준비 · 막간 · 결말의 차례를 통째로 옮기는 것은 tools/build_story.py(data/story) — 번역 읽기(korean · load_po …)는 여기 것을 가져다 쓴다.
"""
import glob
import json
import os
import re
import unicodedata
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BEGINS = re.compile(r'[Ee]ach investigator begins play (?:at|in) ([^.]+)\.')
FOLDERS = ('campaigns', 'return_campaigns')


HANGUL = re.compile('[가-힣]')
RESOLUTION_ID = re.compile(r'^R(\d+)$')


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


# 12-23 02:25 망령 「예라고 하면 나오는 글귀가 미번역 영문이에요」: 앱의 글과 번역 파일의 글이 악센트 꼴(é) · 따옴표 하나만 달라도 번역을 못 찾았고,
# 같은 문장(「Shuffle the remaining …」)이 다른 시나리오에만 번역돼 있기도 하다 — 글자만 남긴 꼴로, 모든 번역 파일에서 한 번 더 찾는다.
SHARED = {}


def loose(text):
    plain = unicodedata.normalize('NFKD', re.sub(r'<[^>]*>', '', text or '')).lower()
    return re.sub(r'[^a-z0-9]', '', plain)


def share_words(source):
    for path in sorted(glob.glob(os.path.join(source, 'i18n', 'ko', '**', '*.po'), recursive=True)):
        for text, made in load_po(path).items():
            if HANGUL.search(made) and loose(text):
                SHARED.setdefault(loose(text), made)
    share_ours()


# 12-23 08:30 (망령 「… 미번역 영문이에요」): 앱에 한국어 번역이 없는 안내 · 막간 글은 우리가 옮긴 것(tools/story_manual.json — 영어 원문 → 한국어)으로 채운다.
def share_ours():
    path = os.path.join(ROOT, 'tools', 'story_manual.json')
    if os.path.exists(path):
        for text, made in load(path).items():
            SHARED.setdefault(loose(text), made)


def korean(text, words):
    made = words.get(text or '', '')
    return made if HANGUL.search(made) else SHARED.get(loose(text), '')


# 12-14 망령 「계 속 계 속 해」(갈리는 결말): 갈림(branch) · 고르기(choose_one)를 물음으로 싣는다 — 물음 글과 선택지 글이 한국어로 있을 때만.
# 물음 = { kind: 'ask', id, text, options: [{ label, lines, more }] }. 탁자는 답을 고르지 않는다 — 끝내기 창에서 사람이 누른 답의 줄만 편다.
YES, NO = '예', '아니요'
# 앱이 속으로만 쓰는 기록지 묶음(글이 「더미」 같은 자리 표시) — 물음으로 쓰지 않는다.
APP_SECTIONS = ('hidden',)
COMPARE_LESS, COMPARE_SAME, COMPARE_MORE = '「{}」이(가) 「{}」보다 적다', '둘이 같다', '「{}」이(가) 「{}」보다 많다'
PICK_ONE = '하나를 골라 주세요.'
MAX_DEPTH = 4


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
# 12-14 「아컴호러 작업 시작」(조건에 따라 갈리는 시작 장소): 글 끝의 한 문장이면 읽는다 — 「Because <i>…</i>, each investigator begins play at X.」(어스레한 카르코사),
# 「Put the remaining locations into play. Each investigator begins play at X.」(진실의 환영). 앞에 다른 문장이 있으면 알림도 같이 싣는다(setup_questions).
SETUP_BEGINS = re.compile(r'(?:^|[\s,])[Ee]ach investigator begins play (?:at|in) (?:the )?([^.(<,]+?)\.$')
BEGINS_ALONE = re.compile(r'^(?:Because [^.]*?, e|E)ach investigator begins play [^.]*\.$')
SETUP_SHUFFLE = re.compile(r'^(?:Shuffle|Add) (?:the )?(?:set-aside )?(.+?)(?: enemy| treachery)? (?:into|to) the encounter deck\.$')
SETUP_REMOVE = re.compile(r'^Remove (?:the )?(?:set-aside )?(.+?)(?: enemy| treachery) from the game\.$')
SETUP_STEP = '[{}={}] 세팅: {}'


def setup_step(text, places):
    """영어 글 한 문장 → 세팅 일(못 읽으면 빈 글)."""
    doom = SETUP_DOOM.match(text or '')
    begins = SETUP_BEGINS.search(re.sub(r'<[^>]+>', '', text or ''))
    if doom:
        return '주요사건 파멸 +' + doom.group(1)
    place = places.get(begins.group(1).lower().replace('’', "'")) if begins else None
    if place:
        return '조사자 이동 ' + place
    # 따로 둔 카드 하나를 조우 덱에 섞거나 게임에서 뺀다 — 이름이 그 시나리오의 따로 둔 카드와 하나로 맞을 때만.
    for pattern, made in ((SETUP_SHUFFLE, '따로 둔 카드에서 조우 덱에 섞기 '), (SETUP_REMOVE, '게임에서 빼기 ')):
        found = pattern.match(text or '')
        code = places.get('aside:' + found.group(1).lower().replace('’', "'")) if found else None
        if code:
            return made + code
    return ''


# 12-17 04:08 망령 「지금 해」(캠페인 가이드의 혼돈 주머니 문장을 다 자동으로): 준비 차례의 토큰 효과(add_chaos_token · remove_chaos_token)를 세팅 일로.
# 「for the remainder of the campaign」이면 「캠페인 주머니」(진행에 적혀 다음 시나리오로 이어진다), 아니면 「주머니 바꾸기」(이 탁자에서만).
BAG_EFFECTS = {'add_chaos_token': 1, 'remove_chaos_token': -1}
CAMPAIGN_LONG = re.compile(r'(?:remainder|rest) of the campaign', re.I)


# 효과에 빠진 토큰이 있다(시간의 숲 「Remove 1 [elder_thing] … Add 1 [tablet] token.」의 효과에는 빼기만) — 영어 글에서도 읽어 효과에 없는 토큰만 더한다.
TEXT_VERB = re.compile(r'\b(add|remove)\b', re.I)
TEXT_TOKEN = re.compile(r'\b(\d+|an?|one|two|three) \[(\w+)\]', re.I)
TEXT_NUMBERS = {'a': 1, 'an': 1, 'one': 1, 'two': 2, 'three': 3}


def text_changes(text):
    changes = {}
    plain = re.sub(r'<[^>]+>', '', text or '')
    if 'chaos bag' not in plain and not re.search(r'\. Add \d', plain):
        return changes
    verbs = list(TEXT_VERB.finditer(plain))
    for found in TEXT_TOKEN.finditer(plain):
        before = [verb for verb in verbs if verb.start() < found.start()]
        if not before:
            continue
        count = TEXT_NUMBERS.get(found.group(1).lower()) or int(found.group(1))
        sign = 1 if before[-1].group(1).lower() == 'add' else -1
        changes[found.group(2)] = changes.get(found.group(2), 0) + sign * count
    return changes


def token_changes(step):
    """효과에 적힌 토큰을 먼저, 글에만 있는 토큰(효과에 빠진 쪽)을 더한다."""
    changes = {}
    for effect in step.get('effects') or []:
        for token in effect.get('tokens') or [] if effect.get('type') in BAG_EFFECTS else []:
            changes[token] = changes.get(token, 0) + BAG_EFFECTS[effect['type']]
    for token, by in text_changes(step.get('text')).items():
        changes.setdefault(token, by)
    return {token: by for token, by in changes.items() if by}


# 주머니를 통째로 만드는 차례(단독 플레이의 주머니 · 72001 필름 파탈의 난이도별 주머니)는 SCED 주머니가 이미 맡는다 — 읽지 않는다.
WHOLE_BAG = 8


def bag_steps(step):
    """차례 하나의 토큰 효과 → 세팅 일(앞의 「세팅: 」은 뺀 것)들. 앱이 효과로 적은 것(앱은 그것으로 캠페인 주머니를 바꾼다) · 「for the remainder of the campaign」은
    「캠페인 주머니」(진행에 적혀 다음 시나리오로 이어진다), 글로만 적힌 것(심연의 공물 축복 · 저주 등)은 「주머니 바꾸기」(이 탁자에서만)."""
    if any(len(effect.get('tokens') or []) >= WHOLE_BAG for effect in step.get('effects') or [] if effect.get('type') == 'add_chaos_token'):
        return []
    lasting = CAMPAIGN_LONG.search(step.get('text') or '') or any(effect.get('type') in BAG_EFFECTS for effect in step.get('effects') or [])
    head = '캠페인 주머니' if lasting else '주머니 바꾸기'
    return ['{} {} {:+d}'.format(head, token, by) for token, by in token_changes(step).items()]


DIFFICULTY_WORDS = {'easy': '쉬움', 'standard': '보통', 'hard': '어려움', 'expert': '전문가'}
CHOICE_KEY = '선택{}'
CHOICE_LABEL = 40


def choice_label(choice, words):
    label = plain_words(korean(choice.get('text'), words) or choice.get('text') or '')
    label = re.sub(r'[|\]\[=]', ' ', label).strip()
    return label if len(label) <= CHOICE_LABEL else label[: CHOICE_LABEL - 1] + '…'


def count_label(numbers, top):
    """[0, 1, 2] → 「0~2」, 가장 큰 수의 묶음은 「8 이상」(앱은 그 수 이상을 맨 끝 선택지로 둔다)."""
    if numbers[-1] == top:
        return '{} 이상'.format(numbers[0])
    return str(numbers[0]) if len(numbers) == 1 else '{}~{}'.format(numbers[0], numbers[-1])


class SetupBags:
    """준비 차례의 토큰 효과를 모두 세팅 일로 — 조건 없는 것 · 난이도 갈림([난이도=…] — 탁자가 펴는 난이도를 답으로 준다) · 예/아니요 갈림(기록지 · 수 비교 —
    펴기 전 질문 「선택n」, 같은 글의 질문이 이미 있으면 build_auto.py merge_bags 가 그 키로 바꾼다) · 대표 조사자가 고르는 것(choose_one → 「선택n」).
    갈림이 겹치면 조건을 이어 붙인다([선택1=아니요] [선택2=예] 세팅: …). 읽지 못한 갈림은 missed(보고용 — 「캠±」로 손으로)."""

    def __init__(self, scenario, words, entries):
        self.by_id = {step.get('id'): step for step in scenario['steps']}
        self.words = words
        self.entries = entries
        self.layouts = sum(1 for step in scenario['steps'] if step.get('type') == 'location_setup')
        self.lines, self.missed = [], []

    def ask_text(self, step):
        """물음 글: 그 차례의 한국어 글, 없으면 기록지 항목으로(setup_questions 와 같은 꼴 — 같은 글이면 merge_bags 가 한 질문으로 합친다)."""
        condition = step.get('condition') or {}
        entry = self.entries.get((condition.get('section'), condition.get('id'))) if condition.get('type') == 'campaign_log' else ''
        return plain_words(korean(step.get('text'), self.words)) or (LOG_ASK.format(plain_words(entry)) if entry else '')

    def step_of(self, step_id):
        return self.by_id.get(step_id) or {} if isinstance(step_id, str) and not step_id.startswith('$') else {}

    def has_bag(self, ids, depth=0):
        steps = [self.step_of(step_id) for step_id in ids]
        return depth < MAX_DEPTH and any(self.made(step) or self.has_bag(self.inner_ids(step), depth + 1) for step in steps)

    def made(self, step):
        """차례 하나가 싣는 줄: 토큰 효과의 세팅 일 · 배치 그림이 여럿인 시나리오의 배치 그림 표시(「배치 그림 <id>」 — build_auto.py 가 장소 놓기 줄로)."""
        layout = ['배치 그림 ' + step['id']] if step.get('type') == 'location_setup' and self.layouts > 1 else []
        return ['세팅: ' + line for line in bag_steps(step)] + layout

    def inner_ids(self, step):
        options = (step.get('condition') or {}).get('options') or []
        choices = (step.get('input') or {}).get('choices') or []
        return [inner for option in options + choices for inner in option.get('steps') or []] + list(step.get('steps') or [])

    def same_everywhere(self, branches, guard, depth):
        """갈래마다 하는 일(물음까지)이 똑같으면(시간의 숲 15 — 시간이 20 미만이든 아니든 같은 고르기) 그 갈림은 묻지 않고 한 갈래만 읽는다."""
        made = []
        for ids in branches:
            other = SetupBags.__new__(SetupBags)
            other.by_id, other.words, other.entries, other.layouts, other.lines, other.missed = self.by_id, self.words, self.entries, self.layouts, [], []
            other.walk(ids, '', depth + 1)
            made.append(other.lines)
        if len(branches) > 1 and made[0] and all(lines == made[0] for lines in made):
            self.walk(branches[0], guard, depth + 1)
            return True
        return False

    def walk(self, ids, guard='', depth=0):
        for step_id in ids:
            step = self.step_of(step_id)
            self.lines += [guard + made for made in self.made(step)]
            if depth >= MAX_DEPTH or not self.has_bag(self.inner_ids(step), depth + 1):
                continue
            condition = step.get('condition') or {}
            options = condition.get('options') or []
            ask = step.get('input') or {}
            self.walk(step.get('steps') or [], guard, depth + 1)
            branches = [option.get('steps') or [] for option in options + (ask.get('choices') or [])]
            if not branches or self.same_everywhere(branches, guard, depth):
                continue
            if step.get('type') == 'branch' and condition.get('campaign_data') == 'difficulty':
                for option in options:
                    self.walk(option.get('steps') or [], guard + '[난이도={}] '.format(DIFFICULTY_WORDS.get(option.get('condition'), '?')), depth + 1)
            elif step.get('type') == 'input' and ask.get('type') == 'choose_one':
                self.choice(step, ask.get('choices') or [], guard, depth)
            elif step.get('type') == 'branch' and options and all('boolCondition' in option for option in options):
                self.yes_no(step, options, guard, depth)
            elif step.get('type') == 'branch' and options and all('numCondition' in option for option in options):
                self.how_many(step, condition, options, guard, depth)
            else:
                self.missed.append(step_id)

    def question(self, step, labels, ask=''):
        ask = (ask or self.ask_text(step)).replace('=', ' ')
        if not ask or len(set(labels)) < len(labels) or not all(labels):
            self.missed.append(step['id'])
            return ''
        made = ' {} = {}'.format(ask, '|'.join(labels))
        # 같은 물음 · 같은 답이 두 갈래에 또 나오면(09635 — 시간에 따라 갈린 두 쪽의 같은 고르기) 한 질문으로.
        same = [line for line in self.lines if line.startswith('질문 ') and line.endswith(made)]
        if same:
            return same[0][3:].split(':')[0]
        key = CHOICE_KEY.format(sum(1 for line in self.lines if line.startswith('질문 ')) + 1)
        self.lines.append('질문 ' + key + ':' + made)
        return key

    def choice(self, step, choices, guard, depth):
        labels = [choice_label(choice, self.words) for choice in choices]
        key = self.question(step, labels, '' if korean(step.get('text'), self.words) else PICK_ONE)
        for choice, label in zip(choices, labels) if key else []:
            self.walk(choice.get('steps') or [], guard + '[{}={}] '.format(key, label), depth + 1)

    def how_many(self, step, condition, options, guard, depth):
        """수에 따라 갈리는 것(심연의 공물 「되찾은 기억」 수): 같은 일을 하는 수끼리 묶어 「0~4 | 5~7 | 8 이상」."""
        groups = {}
        for option in sorted(options, key=lambda option: option['numCondition']):
            groups.setdefault(tuple(option.get('steps') or []), []).append(option['numCondition'])
        last = max(number for numbers in groups.values() for number in numbers)
        labels = [count_label(numbers, last) for numbers in groups.values()]
        key = self.question(step, labels)
        for (steps, _), label in zip(groups.items(), labels) if key else []:
            self.walk(list(steps), guard + '[{}={}] '.format(key, label), depth + 1)

    def yes_no(self, step, options, guard, depth):
        key = self.question(step, [NO, YES])
        for option in options if key else []:
            self.walk(option.get('steps') or [], guard + '[{}={}] '.format(key, YES if option['boolCondition'] else NO), depth + 1)


def plain_words(text):
    for pattern, made in MARKS:
        text = pattern.sub(made, text)
    return text.strip()


def whole_step(text):
    """그 글이 세팅 일 한 문장뿐인가 — 그러면 알림 없이 일만 싣는다. 시작 장소 문장이 긴 글의 끝에 붙은 것이면 알림도 같이 싣는다."""
    bare = re.sub(r'<[^>]+>', '', text or '')
    return not SETUP_BEGINS.search(bare) or bool(BEGINS_ALONE.match(bare))


def setup_questions(scenario, words, entries, places):
    by_id = {step.get('id'): step for step in scenario['steps']}
    asked = {}
    # 같은 기록지 항목을 다시 보는 갈림(글이 없는 것)은 앞에서 그 항목으로 물은 질문 아래에 잇는다(진실의 환영 — 조던 페리).
    same = {}
    for step_id in scenario.get('setup') or []:
        step = by_id.get(step_id) or {}
        condition = step.get('condition') or {}
        options = condition.get('options') or []
        entry = entries.get((condition.get('section'), condition.get('id'))) if condition.get('type') == 'campaign_log' else ''
        seen = (condition.get('type'), condition.get('section'), condition.get('id'))
        question = plain_words(korean(step.get('text'), words)) or (LOG_ASK.format(plain_words(entry)) if entry else '') or same.get(seen, '')
        if question and condition.get('type') == 'campaign_log':
            same.setdefault(seen, question)
        if step.get('type') != 'branch' or not question or not options or any('boolCondition' not in option for option in options):
            continue
        for option in options:
            does = [by_id.get(inner) or {} for inner in option.get('steps') or [] if isinstance(inner, str)]
            answer = YES if option['boolCondition'] else NO
            for inner in does:
                step = setup_step(inner.get('text'), places)
                text = plain_words(korean(inner.get('text'), words))
                if not inner.get('type') and (step or text):
                    asked.setdefault(question, []).append((answer, step, text, whole_step(inner.get('text'))))
    lines = []
    for index, (question, notices) in enumerate((question, notices) for question, notices in asked.items() if notices):
        key = ASK_KEY.format(index + 1)
        lines.append(SETUP_QUESTION.format(key, question))
        for answer, step, text, whole in notices:
            lines += [SETUP_NOTICE.format(key, answer, text)] if text and not (step and whole) else []
            lines += [SETUP_STEP.format(key, answer, step)] if step else []
    # 같은 답에 같은 일이 두 번이면(시작 장소를 두 차례에서 말한다) 뒤의 것만 남긴다.
    return [line for at, line in enumerate(lines) if '] 세팅: ' not in line or line not in lines[at + 1 :]]


def place_names(cards, encounter, aside=()):
    """그 시나리오 세트의 장소 이름(영어, the 뗀 소문자) → 번호. 같은 이름이 둘이면 뺀다. 따로 둔 카드는 「aside:이름」 열쇠로 같이 싣는다."""
    names = {}
    by_code = {card['code']: card for card in cards}
    for code in dict.fromkeys(aside):
        name = 'aside:' + (by_code.get(code, {}).get('name_en') or '').lower()
        names[name] = None if name in names else code
    for card in cards:
        if card.get('type_code') == 'location' and card.get('encounter_code') == encounter:
            name = re.sub(r'^the ', '', (card.get('name_en') or '').lower())
            names[name] = None if name in names else card['code']
    return {name: code for name, code in names.items() if code}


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


# 12-14 망령 「품이 드는거 전부 다 해」(배치는 손으로): 그 자료의 배치 그림(location_setup — 칸마다 카드 번호)이 늘 하는 차례에 하나뿐이고
# 칸이 모두 우리 자료의 장소 카드면 「세팅: 장소 놓기 <카드> @ 줄,칸」 줄로 옮긴다(tools/layouts.json — build_auto.py 가 배치가 없는 시나리오에만 얹는다).
# 빈 줄 · 빈 칸은 좁혀 적는다. 배치가 둘 이상(조건으로 갈림)이거나 번호가 아닌 칸이 있으면 옮기지 않는다.
CELL = re.compile(r'^(\d{5}[a-z]?)(?:_back)?$')
EMPTY_CELLS = ('blank', 'placeholder')
PLACE_STEP = '세팅: 장소 놓기 {} @ {},{}'


def layout_lines(scenario, places):
    always = set(scenario.get('setup') or [])
    grids = [step['locations'] for step in scenario['steps'] if step.get('type') == 'location_setup']
    fixed = [step['locations'] for step in scenario['steps'] if step.get('type') == 'location_setup' and step.get('id') in always]
    if len(grids) != 1 or not fixed:
        return []
    cells = [(row, column, cell) for row, line in enumerate(fixed[0]) for column, cell in enumerate(line) if cell not in EMPTY_CELLS]
    codes = [CELL.match(cell) for _, _, cell in cells]
    if not cells or not all(codes) or any(found.group(1) not in places for found in codes):
        return []
    # 확실한 것만: 판(a · b)이 있는 장소는 안내서가 무작위로 고르게 하는 것이 많고, 같은 번호가 두 칸이면 장수를 알 수 없다 — 그런 배치는 옮기지 않는다.
    numbers = [found.group(1) for found in codes]
    if any(not number.isdigit() for number in numbers) or len(set(numbers)) != len(numbers):
        return []
    rows = sorted({row for row, _, _ in cells})
    columns = sorted({column for _, column, _ in cells})
    return [PLACE_STEP.format(found.group(1), rows.index(row), columns.index(column)) for (row, column, _), found in zip(cells, codes)]


# 12-17 04:15 망령 「지하 세계의 포식자 세팅도 제대로 못 하네요 — 아컴의 숲 6장 중 4장」 · 「잊힌 시대 탐험이라던지 등등도」:
# SCED 자료에 처음 놓이는 장소가 없는 시나리오(TTS 가 스크립트로 무작위 배치)가 많았다 — 안내서의 배치 그림을 칸 그대로 옮긴다(무작위 판 · 같은 이름 여러 장 포함).
# 칸 = [줄, 칸, 카드 번호(「_back」이면 공개 전 면 — 같은 뒷면의 카드 가운데 무작위) 또는 이름 자리(atwood_farm 등 — names 에 영어 이름)]. 배치 그림이 여럿이면 준비 차례에 늘 있는 것 하나만(없으면 싣지 않는다).
# tools/build_auto.py merge_grids 가 그 시나리오의 더미 · 따로 둔 카드와 맞춰 「장소 놓기」 · 「더미 …에서 놓기」 줄로 바꾼다.
def layout_grid(scenario):
    always = set(scenario.get('setup') or [])
    steps = [step for step in scenario['steps'] if step.get('type') == 'location_setup']
    chosen = steps if len(steps) == 1 else [step for step in steps if step.get('id') in always]
    if not steps:
        return None
    if len(chosen) != 1:
        chosen = [dict(steps[0], locations=[])]
    cells = [[row, column, cell] for row, line in enumerate(chosen[0]['locations']) for column, cell in enumerate(line) if cell not in EMPTY_CELLS]
    every = {step['id']: [[row, column, cell] for row, line in enumerate(step['locations']) for column, cell in enumerate(line) if cell not in EMPTY_CELLS] for step in steps}
    names = {item['code']: item.get('name') for step in steps for item in step.get('location_names') or []}
    return {'cells': cells, 'names': names, 'many': len(steps), 'layouts': every}


def write_places(source, cards, scenes, references, by_name):
    """시작 장소(tools/starts.json)와 배치 그림(tools/layouts.json)을 적는다."""
    starts, missed, layouts, grids = {}, [], {}, {}
    place_codes = {card['code'] for card in cards if card.get('type_code') == 'location'}
    for folder in FOLDERS:
        for path in sorted(glob.glob(os.path.join(source, folder, '**', '*.json'), recursive=True)):
            scenario = load(path)
            if not isinstance(scenario, dict) or 'steps' not in scenario:
                continue
            key = scenario.get('id') if scenario.get('id') in references else by_name.get((scenario.get('scenario_name') or '').lower())
            if not key:
                continue
            # 돌아온 판의 배치 그림은 본편 배치에 더한 뒤의 모습(다 펼친 판)이라 준비 때의 배치가 아니다 — 본편 폴더의 것만 옮긴다.
            placed = layout_lines(scenario, place_codes) if folder == FOLDERS[0] else []
            grid = layout_grid(scenario) if folder == FOLDERS[0] else None
            for reference in references[key] if grid else []:
                grids.setdefault(reference, grid)
            for reference in references[key] if placed else []:
                layouts.setdefault(reference, placed)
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
    with open(os.path.join(ROOT, 'tools', 'layouts.json'), 'w', encoding='utf-8') as handle:
        json.dump(dict(sorted(layouts.items())), handle, ensure_ascii=False, indent=2)
        handle.write('\n')
    with open(os.path.join(ROOT, 'tools', 'layout_grids.json'), 'w', encoding='utf-8') as handle:
        json.dump(dict(sorted(grids.items())), handle, ensure_ascii=False, indent=1)
        handle.write('\n')
    print('starts', len(starts), '· 장소를 못 찾음', len(missed), '· 배치 그림', len(layouts), '· 배치 칸(무작위 포함)', len(grids))
    for line in sorted(set(missed)):
        print('  ', line)


GUIDE_WORDS = {'Setup': '준비', 'Standalone Setup': '단독 플레이 준비', 'Intro': '도입', 'Cultists Who Got Away': '도망친 사교도', 'Cultists We Interrogated': '심문한 사교도', 'Campaign Notes': '캠페인 기록'}


def section_titles(source, folder, words):
    """그 캠페인 기록지의 칸 이름(campaign.json 의 campaign_log) — 한국어 번역이 있으면 그것."""
    path = os.path.join(source, folder, 'campaign.json')
    campaign = load(path) if os.path.exists(path) else {}
    return {item['id']: LOGBOOK_WORDS.get(item.get('title')) or korean(item.get('title'), words) or GUIDE_WORDS.get(item.get('title'), item.get('title', '')) for item in campaign.get('campaign_log') or [] if item.get('id')}


# 12-23 01:42 망령 「기록지는 PDF이미지가 아니라 해당 느낌의 UI 로 바꿔서 실질적으로 이용하기 편리하도록 싹 개선해」: 캠페인마다 다른 기록지의 칸(campaign_log)을
# data/logbook.json = { 캠페인 열쇠(js/campaign.js campaignOf): [{ id, title, type, items? }] } 로. 화면은 js/logbook.js 의 표 SECTIONS.
LOGBOOK_FOLDERS = {
    'notz': '01', 'dwl': '02', 'ptc': '03', 'tfa': '04', 'tcu': '05', 'tdea': '06a', 'tdeb': '06b', 'tic': '07', 'eoe': '08', 'tskc': '09', 'fhv': '10', 'tdc': '11',
    'boa': '12', 'cob': '13',
}
LOGBOOK_TYPES = {
    None: 'list', 'count': 'count', 'supplies': 'seatlist', 'investigator_count': 'seatcount', 'relationship': 'rel', 'checklist': 'checks', 'scarlet_keys': 'keys',
    'partner': 'people', 'glyphs': 'list',
}
LOGBOOK_WORDS = {
    'Cultists Who Got Away': '도망친 추종자', 'Cultists We Interrogated': '심문한 추종자', 'Sacrificed to Yog-Sothoth': '요그 소토스에게 바쳐진 제물',
    'Memories Recovered': '되찾은 기억', 'Evidence of Kadath': '카다스의 증거', 'Steps of the Bridge': '다리의 진척도', 'Time Passed': '경과한 시간', 'Keys': '열쇠',
    'Possible Suspects': '용의자', 'Possible Hideouts': '은신처 후보', 'The Wellspring of Fortune': '행운의 원천', 'Day / Time': '날짜 · 시간',
}
# 고를 것이 정해져 있는데 앱 자료에는 목록이 없는 칸 → 카드 번호(이름은 우리 카드 자료에서) · 이름.
LOGBOOK_CARDS = {'possible_suspects': ['07076', '07077', '07078', '07079', '07080', '07081'], 'possible_hideouts': ['07070', '07071', '07072', '07073', '07074', '07075']}
LOGBOOK_NAMES = {
    'supplies': ['Provisions', 'Medicine', 'Gasoline', 'Blanket', 'Canteen', 'Compass', 'Binoculars', 'Chalk', 'Pocketknife', 'Pickaxe', 'Rope', 'Torches', 'Map', 'Pendant'],
}


def logbook_items(section, say, card_names):
    if section['id'] in LOGBOOK_CARDS:
        return [{'id': code, 'name': card_names[code]} for code in LOGBOOK_CARDS[section['id']]]
    if section['id'] in LOGBOOK_NAMES:
        return [{'id': name.lower(), 'name': say(name)} for name in LOGBOOK_NAMES[section['id']]]
    listed = section.get('checklist') or section.get('scarlet_keys') or section.get('partners') or []
    made = []
    for item in listed:
        code = item.get('id') or item.get('code')
        row = {'id': code, 'name': card_names.get(code) or say(item.get('name'))}
        row.update({key: item[key] for key in ('health', 'sanity') if item.get(key)})
        made.append(row)
    return made


def write_logbook(source, card_names):
    made, missing = {}, set()
    for folder, key in LOGBOOK_FOLDERS.items():
        path = os.path.join('campaigns', folder)
        words = {}
        for shared in sorted(glob.glob(os.path.join(source, 'i18n', 'ko', path, '*.po'))):
            words.update(load_po(shared))

        def say(text):
            found = LOGBOOK_WORDS.get(text) or korean(text, words)
            if not found:
                missing.add(text)
            return found or text

        rows, header = [], ''
        for section in load(os.path.join(source, path, 'campaign.json')).get('campaign_log') or []:
            if section.get('hidden') or section['id'] in ('campaign_notes', 'current_day'):
                continue
            if section.get('type') == 'header':
                header = say(section['title'])
                continue
            row = {'id': section['id'], 'title': say(section['title']), 'type': LOGBOOK_TYPES[section.get('type')]}
            items = logbook_items(section, say, card_names)
            if items:
                row['items'] = items
            if section['id'] in LOGBOOK_CARDS:
                row['type'] = 'checks'
            if header and row['type'] != 'people' and folder == 'eoe':
                row['title'] = header + ' — ' + row['title']
            rows.append(row)
        if folder == 'fhv':
            rows.append({'id': 'current_day', 'title': say('Day / Time'), 'type': 'text'})
        made[key] = rows
    with open(os.path.join(ROOT, 'data', 'logbook.json'), 'w', encoding='utf-8') as handle:
        json.dump(made, handle, ensure_ascii=False, separators=(',', ':'), sort_keys=True)
    print('기록지 칸', sum(len(rows) for rows in made.values()), '· 한국어가 없는 이름', sorted(missing))


def set_names_of(source):
    """조우 세트 번호 → 한국어 이름. 앱에 번역이 없는 세트(시나리오와 이름이 같은 세트가 거의 다)는 우리 카드 자료의 이름으로."""
    words = load_po(os.path.join(source, 'i18n', 'ko', 'encounter_sets.po'))
    ours = {loose(item['name_en']): item['name'] for item in load(os.path.join(ROOT, 'data', 'meta.json'))['encounters'].values() if item.get('name_en')}
    return {item['code']: korean(item['name'], words) or ours.get(loose(item['name'])) or item['name'] for item in load(os.path.join(source, 'encounter_sets.json'))}


def main():
    source = sys.argv[1]
    share_words(source)
    cards = load(os.path.join(ROOT, 'data', 'encounter.json'))
    references, by_name = {}, {}
    for card in cards:
        if card.get('type_code') == 'scenario':
            references.setdefault(card.get('encounter_code'), []).append(card['code'])
            by_name[(card.get('name_en') or '').lower()] = card.get('encounter_code')
    campaign_entries, questions, bags, bag_missed = {}, {}, {}, {}
    scenes = load(os.path.join(ROOT, 'data', 'sced.json'))['scen']
    write_places(source, cards, scenes, references, by_name)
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
        asked = setup_questions(scenario, words, campaign_entries[folder], place_names(cards, key, (scenes.get(references[key][0]) or {}).get('aside') or ()))
        for reference in references[key] if asked else []:
            questions[reference] = asked
        found = SetupBags(scenario, words, campaign_entries[folder])
        found.walk(scenario.get('setup') or [])
        for reference in references[key] if found.lines else []:
            bags[reference] = found.lines
        for reference in references[key] if found.missed else []:
            bag_missed[reference] = found.missed
    write_logbook(source, {card['code']: card.get('name') for card in cards})
    with open(os.path.join(ROOT, 'tools', 'setup_questions.json'), 'w', encoding='utf-8') as handle:
        json.dump(questions, handle, ensure_ascii=False, indent=2, sort_keys=True)
        handle.write('\n')
    with open(os.path.join(ROOT, 'tools', 'setup_bags.json'), 'w', encoding='utf-8') as handle:
        json.dump({'lines': bags, 'missed': bag_missed}, handle, ensure_ascii=False, indent=2, sort_keys=True)
        handle.write('\n')
    print('준비의 혼돈 주머니 줄', len(bags), '시나리오', sum(len(lines) for lines in bags.values()), '줄 · 못 읽은 갈림', bag_missed)
    print('펴기 전 질문', len(questions), '시나리오', sum(1 for lines in questions.values() for line in lines if line.startswith('질문 ')), '개')


if __name__ == '__main__':
    main()
