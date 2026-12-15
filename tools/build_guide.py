"""Arkham Cards 앱의 캠페인 자료(zzorba/arkham-cards-data)에서 안내서의 내용을 옮긴다 — 한 번에 넷을 만든다.

    python -I tools/build_guide.py <arkham-cards-data 폴더>

12-14 망령 「할 거 계속 해」 · 「계속 계속 해」 · 「품이 드는거 전부 다 해」로 하나씩 늘린 것을 한 도구로 모았다(같은 자료 · 같은 시나리오 맞추기).

1. tools/starts.json — 시나리오마다 조사자가 시작하는 장소 { 참조 카드 번호: 장소 카드 번호 }.
   조건 없이 늘 하는 준비 차례(setup 목록 · 그 묶음 안)의 「Each investigator begins play at <장소>.」 한 문장만 읽는다. 갈리는 것은 읽지 않는다.
2. tools/layouts.json — 배치 그림(location_setup)을 「세팅: 장소 놓기 <카드> @ 줄,칸」 줄로. 본편 폴더 · 배치가 하나뿐 · 판(a · b)이나 겹친 번호가 없는 것만.
3. tools/setup_questions.json — 준비 차례의 갈림(기록지에 X 가 있으면 …)을 「질문」 줄과 답에 따른 「알림」(꼴이 정해진 한 문장은 「세팅」) 줄로.
4. data/resolutions.json — 결말마다 할 일. 아래 설명.
   1 ~ 3 은 tools/build_auto.py 가 data/auto.json 에 얹는다(merge_layouts · merge_starts · merge_questions — 이미 그 줄이 있는 시나리오는 그대로).

결말마다 할 일(data/resolutions.json):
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
BEGINS = re.compile(r'[Ee]ach investigator begins play (?:at|in) ([^.]+)\.')
FOLDERS = ('campaigns', 'return_campaigns')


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
CARD_ASKS = {'has_card': '‘{}’ 카드를 덱에 가진 조사자가 있나요?', 'campaign_log_section_exists': '조사자 ‘{}’이(가) 이 캠페인에 있나요?'}


class Reader:
    """시나리오 하나의 결말 차례를 줄로 읽는다."""

    def __init__(self, scenario, words, entries, names):
        self.names = names
        self.by_id = {step.get('id'): step for step in scenario['steps']}
        self.by_resolution = {resolution.get('id'): resolution for resolution in scenario.get('resolutions') or []}
        self.words = words
        self.entries = entries
        self.root = ''

    def option(self, label, source, seen, depth):
        """선택지 하나: 그 선택지의 효과와 차례들."""
        lines, more = effects_lines({}, source.get('effects') or [], self.words)
        inner, missed = self.walk(list(source.get('steps') or []), seen, depth + 1)
        return {'label': label, 'lines': lines + inner, 'more': more or missed, '_sets': self.hidden_sets(source)}

    def hidden_sets(self, source):
        """그 선택지가 켜는 앱 안쪽 표시(hidden 묶음)들 — 뒤의 갈림이 이 표시를 보고 갈린다."""
        own = list(source.get('effects') or [])
        inner = [effect for step_id in source.get('steps') or [] if isinstance(step_id, str) for effect in (self.by_id.get(step_id) or {}).get('effects') or []]
        return {effect.get('id') for effect in own + inner if effect.get('type') == 'campaign_log' and effect.get('section') in APP_SECTIONS and not effect.get('remove')}

    def follow_flag(self, step, lines, seen, depth):
        """앱 안쪽 표시로 갈리는 갈림: 앞에서 그 표시를 켠 물음을 찾아, 켠 답 아래에는 「예」 쪽 · 안 켠 답 아래에는 「아니요」 쪽 차례를 잇는다. 찾았으면 True."""
        condition = step.get('condition') or {}
        options = condition.get('options') or []
        flag = condition.get('id')
        hidden = step.get('type') == 'branch' and condition.get('type') == 'campaign_log' and condition.get('section') in APP_SECTIONS
        asked = next((line for line in reversed(lines) if line['kind'] == 'ask' and any(flag in option.get('_sets', ()) for option in line['options'])), None)
        if not hidden or not asked or any('boolCondition' not in option for option in options):
            return False
        by_answer = {option['boolCondition']: option for option in options}
        for option in asked['options']:
            extra = self.option('', by_answer.get(flag in option.get('_sets', ())) or {}, seen, depth)
            option['lines'] += [line for line in extra['lines'] if line not in option['lines']]
            option['more'] = option['more'] or extra['more']
        return True

    def by_resolution_steps(self, step):
        """「지금 결말이 R2 면」 갈림: 읽고 있는 결말에 맞는 쪽의 선택지(없으면 그 밖 쪽). 그런 갈림이 아니면 None."""
        condition = step.get('condition') or {}
        if step.get('type') != 'branch' or condition.get('type') != 'scenario_data' or condition.get('scenario_data') != 'resolution':
            return None
        return next((option for option in condition.get('options') or [] if option.get('condition') == self.root), condition.get('default_option') or {})

    def branch_question(self, step):
        """갈림의 물음 글: 차례의 글, 없으면 기록지 항목의 글로 지은 물음. 못 지으면 빈 글."""
        condition = step.get('condition') or {}
        own = korean(step.get('text'), self.words)
        entry = self.entries.get((condition.get('section'), condition.get('id'))) if condition.get('type') == 'campaign_log' else ''
        # 카드를 가졌나 · 그 조사자가 캠페인에 있나: 카드 이름(우리 자료의 한국어 이름)으로 물음을 짓는다.
        named = CARD_ASKS.get(condition.get('type'))
        card = self.names.get(condition.get('card') or condition.get('section')) if named else ''
        return own or (LOG_QUESTION.format(entry) if entry else '') or (named.format(card) if card else '')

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
            # 줄이 없는 물음도 일단 둔다 — 뒤의 갈림이 이 물음의 답(앱 안쪽 표시)으로 갈릴 수 있다. 끝까지 빈 것은 tidy 가 걷는다.
            return [asked], False
        effects = (step.get('effects') or []) + ((step.get('input') or {}).get('effects') or [] if input_kind == 'counter' else [])
        lines, more = ([], True) if kind and not effects else effects_lines(step, effects, self.words)
        # 줄로 못 옮긴 차례라도 그 차례의 글(할 일을 말로 적은 것)이 한국어로 있으면 그 글을 싣는다 — 사람이 글대로 한다.
        said = korean(step.get('text'), self.words)
        if not lines and said and kind != 'branch':
            return [{'kind': 'text', 'text': said}], False
        return lines, more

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
            if self.follow_flag(step, lines, seen, depth + 1):
                continue
            chosen = self.by_resolution_steps(step)
            if chosen is not None:
                made, missed = effects_lines({}, chosen.get('effects') or [], self.words)
                lines += [line for line in made if line not in lines]
                more = more or missed
                waiting = [inner for inner in chosen.get('steps') or [] if isinstance(inner, str)] + waiting
                continue
            made, missed = self.step(step, seen, depth)
            lines += [line for line in made if line not in lines]
            more = more or missed
            # 종류 없는 차례가 품은 차례들은 이어서 한다(묶음).
            waiting = ([inner for inner in (step.get('steps') or []) if isinstance(inner, str)] if not step.get('type') else []) + waiting
        return lines, more


def tidy(lines):
    """다 읽은 줄들을 다듬는다: 어느 답에도 줄이 없는 물음은 걷고(못 읽은 것이 있었으면 그것만 알린다 — True), 읽는 동안만 쓴 표시(_sets)는 뗀다."""
    kept, more = [], False
    for line in lines:
        if line['kind'] != 'ask':
            kept.append(line)
            continue
        for option in line['options']:
            option.pop('_sets', None)
            option['lines'], missed = tidy(option['lines'])
            option['more'] = option['more'] or missed
        if any(option['lines'] for option in line['options']):
            kept.append(line)
        else:
            more = more or any(option['more'] for option in line['options'])
    return kept, more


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


def scenario_resolutions(scenario, words, entries, names):
    reader = Reader(scenario, words, entries, names)
    out = []
    for resolution in scenario.get('resolutions') or []:
        name = resolution_name(resolution)
        if name:
            reader.root = resolution['id']
            lines, more = reader.walk(list(resolution.get('steps') or []), {resolution['id']})
            lines, missed = tidy(lines)
            out.append({'id': resolution['id'], 'name': name, 'lines': lines, 'more': more or missed})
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


def write_places(source, cards, scenes, references, by_name):
    """시작 장소(tools/starts.json)와 배치 그림(tools/layouts.json)을 적는다."""
    starts, missed, layouts = {}, [], {}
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
    print('starts', len(starts), '· 장소를 못 찾음', len(missed), '· 배치 그림', len(layouts))
    for line in sorted(set(missed)):
        print('  ', line)



# 12-15 망령 「시작할 때 캠페인 가이드도 안 띄워주고」 · 「캠페인 가이드는 어디서 보지?」: 시나리오마다 안내서의 준비 차례(도입 글 · 모을 조우 세트 · 준비 지시 · 갈림)를
# 읽는 차례대로 data/guide/<묶음>.json 에 싣는다(탁자의 「캠페인 안내」 창 — 펼 때 한 번 저절로 뜬다). 한국어 번역이 없는 글은 영어 그대로.
# 줄 = {k: story(이야기 글) | title | text | bullet | sets(조우 세트) | ask(갈림의 물음) | opt(그 답), s: 글, d: 들여쓰기}. 결말의 글은 싣지 않는다(끝내기 창이 할 일만 보여 준다).
GUIDE_DEPTH = 3
GUIDE_SKIP = ('location_setup', 'location_connectors', 'border', 'resolution', 'xp_count', 'investigator_setup', 'table', 'travel_cost')
GUIDE_QUIET_INPUTS = ('play_scenario', 'send_campaign_link', 'receive_campaign_link', 'save_decks', 'upgrade_decks', 'scenario_investigators')
GUIDE_BY_CASE = '경우에 따라:'
GUIDE_WORDS = {'Setup': '준비', 'Standalone Setup': '단독 플레이 준비', 'Intro': '도입', 'Cultists Who Got Away': '도망친 사교도', 'Cultists We Interrogated': '심문한 사교도', 'Campaign Notes': '캠페인 기록'}
GUIDE_CASES = {'player_count': '조사자 수에 따라:', 'difficulty': '난이도에 따라:', 'version': '판(본편 · 돌아온 …)에 따라:'}
GUIDE_LABELS = {'easy': '쉬움', 'standard': '보통', 'hard': '어려움', 'expert': '전문가'}
GUIDE_ELSE = '그 밖'
GUIDE_COUNT = '기록지 「{}」에 적힌 수에 따라:'


class Guide:
    def __init__(self, scenario, words, entries, names, set_names, sections=None):
        self.by_id = {step.get('id'): step for step in scenario['steps']}
        self.sections = sections or {}
        self.words = words
        self.entries = entries
        self.names = names
        self.set_names = set_names

    def say(self, text):
        return (korean(text, self.words) or GUIDE_WORDS.get(text) or text or '').strip()

    def node(self, kind, text, depth):
        return [{'k': kind, 's': text, 'd': depth}] if text else []

    def question(self, step):
        condition = step.get('condition') or {}
        entry = self.entries.get((condition.get('section'), condition.get('id'))) if condition.get('type') == 'campaign_log' else ''
        named = CARD_ASKS.get(condition.get('type'))
        card = self.names.get(condition.get('card') or condition.get('section')) if named else ''
        case = GUIDE_CASES.get(condition.get('scenario_data') or condition.get('campaign_data'), GUIDE_BY_CASE)
        # 12-15 망령 「캠페인 안내서 ui 좀 더 다듬고」: 기록지 항목 수로 갈리는 갈림은 어느 칸의 수인지 말한다(「경우에 따라:」 대신).
        section = self.sections.get(condition.get('section')) if condition.get('type') == 'campaign_log_count' else ''
        case = GUIDE_COUNT.format(section) if section else case
        return self.say(step.get('text')) or (LOG_QUESTION.format(entry) if entry else '') or (named.format(card) if card else '') or case

    def option_label(self, option):
        if 'boolCondition' in option:
            return YES if option['boolCondition'] else NO
        bare = str(option.get('numCondition', option.get('condition', GUIDE_ELSE)))
        return self.say(option.get('prompt') or option.get('text')) or GUIDE_LABELS.get(bare, bare)

    def options(self, pairs, depth):
        """선택지마다 [답 딱지, 그 아래 차례들]. 바로 앞 선택지와 차례가 같으면 딱지만 잇는다(「1 · 2」)."""
        groups = []
        for label, source in pairs:
            inner = self.walk([step for step in source.get('steps') or [] if isinstance(step, str)], depth + 1)
            if not inner:
                continue
            if groups and groups[-1][1] == inner:
                groups[-1][0].append(label)
            else:
                groups.append(([label], inner))
        return [node for labels, inner in groups for node in self.node('opt', ' · '.join(labels), depth) + inner]

    def branch(self, step, depth):
        condition = step.get('condition') or {}
        pairs = [(self.option_label(option), option) for option in condition.get('options') or []]
        pairs += [(GUIDE_ELSE, condition['default_option'])] if condition.get('default_option') else []
        made = self.options(pairs, depth) if depth < GUIDE_DEPTH else []
        return self.node('ask', self.question(step), depth) + made if made else []

    def choice(self, step, depth):
        choices = (step.get('input') or {}).get('choices') or []
        made = self.options([(self.say(choice.get('text')), choice) for choice in choices], depth) if depth < GUIDE_DEPTH else []
        labels = [node for choice in choices for node in self.node('bullet', self.say(choice.get('text')), depth)]
        return self.node('ask', self.say(step.get('text')) or PICK_ONE, depth) + (made or labels)

    def step(self, step, depth):
        kind = step.get('type')
        input_kind = (step.get('input') or {}).get('type')
        if step.get('hidden') and kind == 'branch' and not step.get('text'):
            return self.options([(self.option_label(option), option) for option in (step.get('condition') or {}).get('options') or []], depth) if depth < GUIDE_DEPTH else []
        if kind in GUIDE_SKIP or input_kind in GUIDE_QUIET_INPUTS:
            return []
        made = self.node('title', self.say(step.get('title')), depth)
        if kind == 'branch':
            return made + self.branch(step, depth)
        if input_kind == 'choose_one':
            return made + self.choice(step, depth)
        if kind == 'encounter_sets':
            sets = ', '.join(self.set_names.get(code, code) for code in step.get('encounter_sets') or [])
            return made + self.node('sets', sets, depth) + self.node('text', self.say(step.get('text')), depth)
        made += self.node('story' if kind == 'story' else 'text', self.say(step.get('text')), depth)
        made += [node for bullet in step.get('bullets') or [] for node in self.node('bullet', self.say(bullet.get('text')), depth)]
        return made + self.walk([inner for inner in step.get('steps') or [] if isinstance(inner, str)], depth)

    def walk(self, ids, depth=0):
        made = []
        for step_id in ids:
            step = self.by_id.get(step_id)
            if step and not str(step_id).startswith('$'):
                made += self.step(step, depth)
        return made


def section_titles(source, folder, words):
    """그 캠페인 기록지의 칸 이름(campaign.json 의 campaign_log) — 한국어 번역이 있으면 그것."""
    path = os.path.join(source, folder, 'campaign.json')
    campaign = load(path) if os.path.exists(path) else {}
    return {item['id']: korean(item.get('title'), words) or GUIDE_WORDS.get(item.get('title'), item.get('title', '')) for item in campaign.get('campaign_log') or [] if item.get('id')}


def write_guides(guides):
    """묶음(캠페인 폴더)마다 한 파일 + 어느 참조 카드가 어느 파일에 있는지(index.json)."""
    folder = os.path.join(ROOT, 'data', 'guide')
    os.makedirs(folder, exist_ok=True)
    index = {}
    for name, made in sorted(guides.items()):
        index.update({reference: name for reference in made if '#' not in reference})
        with open(os.path.join(folder, name + '.json'), 'w', encoding='utf-8') as handle:
            json.dump(made, handle, ensure_ascii=False, separators=(',', ':'), sort_keys=True)
    with open(os.path.join(folder, 'index.json'), 'w', encoding='utf-8') as handle:
        json.dump(index, handle, ensure_ascii=False, separators=(',', ':'), sort_keys=True)
    print('캠페인 안내', len(index), '시나리오', len(guides), '묶음')


def main():
    source = sys.argv[1]
    cards = load(os.path.join(ROOT, 'data', 'encounter.json'))
    references, by_name = {}, {}
    for card in cards:
        if card.get('type_code') == 'scenario':
            references.setdefault(card.get('encounter_code'), []).append(card['code'])
            by_name[(card.get('name_en') or '').lower()] = card.get('encounter_code')
    out, campaign_entries, questions, guides = {}, {}, {}, {}
    set_words = load_po(os.path.join(source, 'i18n', 'ko', 'encounter_sets.po'))
    set_names = {item['code']: korean(item['name'], set_words) or item['name'] for item in load(os.path.join(source, 'encounter_sets.json'))}
    scenes = load(os.path.join(ROOT, 'data', 'sced.json'))['scen']
    write_places(source, cards, scenes, references, by_name)
    names = {card['code']: card.get('name') for card in cards + load(os.path.join(ROOT, 'data', 'player.json')) if HANGUL.search(card.get('name') or '')}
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
        guide = Guide(scenario, words, campaign_entries[folder], names, set_names, section_titles(source, folder, words))
        nodes = guide.walk(scenario.get('setup') or [])
        for reference in references[key] if nodes else []:
            guides.setdefault(os.path.basename(folder), {}).setdefault(reference, nodes)
        # 12-15 망령 「결말 글도 끝내기 창에서 읽을 수 있게 — 응」: 결말마다 그 결말의 글과 그 차례 안의 이야기 글을 「<참조 카드>#<결말 id>」 로 같은 파일에.
        for resolution in scenario.get('resolutions') or []:
            told = guide.node('story', guide.say(resolution.get('text')), 0)
            told += [node for node in guide.walk([step for step in resolution.get('steps') or [] if isinstance(step, str)]) if node['k'] == 'story']
            for reference in references[key] if told else []:
                guides.setdefault(os.path.basename(folder), {}).setdefault(reference + '#' + resolution['id'], told)
        made = scenario_resolutions(scenario, words, campaign_entries[folder], names)
        asked = setup_questions(scenario, words, campaign_entries[folder], place_names(cards, key, (scenes.get(references[key][0]) or {}).get('aside') or ()))
        for reference in references[key] if asked else []:
            questions[reference] = asked
        if any(resolution['lines'] for resolution in made):
            for reference in references[key]:
                out[reference] = made
    write_guides(guides)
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
