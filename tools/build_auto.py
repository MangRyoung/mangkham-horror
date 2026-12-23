"""TTS 모드 SCED 의 자동화 자료를 뽑아 data/auto.json(자동화 구문 DB)을 만든다.

쓰는 법: python -I tools/build_auto.py <SCED 폴더> <SCED-downloads 폴더>
        python -I tools/build_auto.py --manual   (손으로 적은 줄만 지금 자료 위에 다시 얹기)
12-09 망령 「카드 중에 자동화 스크립트들 있는 거 … 구문 DB 에 넣어둬. 마찬가지로 시나리오 자동화도 기본 DB 에서 작업해」.
SCED 코드를 옮기지 않는다 — 카드 · 시나리오에 달린 **자료**(사용 횟수 · 고대 표식 보정 · 난이도별 혼돈 주머니 · 기호 토큰 보정)를 구문 줄로 바꿔 적고,
스크립트가 달린 카드 · 시나리오 도우미는 무엇이 있는지만 「스크립트」 줄로 적어 둔다(아직 손으로 하는 것의 목록).

만드는 것:
  assets  탁자가 쓰는 그림 주소(혼돈 토큰 · 피해 · 공포 · 자원 · 단서 · 파멸 · 행동)
  cards   카드 번호 → 구문 줄들
  scen    시나리오 참조 카드 번호 → 구문 줄들
구문 줄의 꼴은 js/auto.js 의 표(SYNTAX)가 정한다. 여기서 쓰는 꼴을 바꾸면 그 표도 같이 고친다.
"""
import difflib
import glob
import json
import os
import re
import sys

REQUIRE = re.compile(r'require\("([^"]+)"\)')
# 난이도 고르개의 토큰 이름 → 우리 토큰 열쇠
BAG_TOKENS = {
    'p1': '+1', '0': '0', 'm1': '-1', 'm2': '-2', 'm3': '-3', 'm4': '-4', 'm5': '-5', 'm6': '-6', 'm7': '-7', 'm8': '-8',
    'skull': 'skull', 'cultist': 'cultist', 'tablet': 'tablet', 'elder': 'elder_thing', 'red': 'auto_fail', 'blue': 'elder_sign',
    'bless': 'bless', 'curse': 'curse', 'frost': 'frost',
}
DIFFICULTIES = {'Easy': '쉬움', 'Standard': '보통', 'Hard': '어려움', 'Expert': '전문가'}
REFERENCE_TOKENS = {'Skull': 'skull', 'Cultist': 'cultist', 'Tablet': 'tablet', 'Elder Thing': 'elder_thing'}
SIDES = {'front': '앞', 'back': '뒤'}
# SCED 가 「X」(글에서 세어야 하는 값)를 적는 숫자
UNKNOWN_MODIFIER = -999
# 사용 횟수 종류 → 한국어
USE_TYPES = {
    'Charge': '충전', 'Ammo': '탄약', 'Secret': '비밀', 'Supply': '보급품', 'Resource': '자원', 'Clue': '단서', 'Offering': '제물',
    'Evidence': '증거', 'Time': '시간', 'Durability': '내구', 'Lock': '자물쇠', 'Whistle': '휘슬', 'Ticket': '표', 'Leyline': '지맥',
}
# 카드 메타자료의 참 / 거짓 칸 → 구문 줄
# 「더미」가 되는 TTS 덱: 오브젝트 종류, 건너뛸 이름(조우 덱 · 주요사건 · 주요목적 · 준비 안내), 이름 → 한국어
DECK_OBJECTS = ('Deck', 'DeckCustom')
PILE_SKIP = re.compile(r'encounter|agenda|^act\b|act deck|setup|addition|helper|instruction|choose|story|resolute|portrait|bonded|token|randomizer|set aside|concealed cards', re.I)
PILE_MIN_KINDS = 3
PILE_NAMES = {
    'exploration deck': '탐사', 'catacombs deck': '지하묘지', 'cultist deck': '사교도', 'unknown places deck': '미지의_장소',
    'leads deck': '단서_추적', 'otherworld deck': '이계', 'prisoner deck': '죄수', 'possibilities deck': '가능성',
    'deck of possibilities': '가능성', 'scanning deck': '탐지',
    'tidal tunnel deck': '조수_터널', 'caverns deck': '동굴', 'woods deck': '숲', 'summit deck': '정상', 'enemy deck': '적',
    'scenario deck': '시나리오', 'reel deck': '필름', 'cthulhu deck': '크툴루',
    'tidal tunnels': '조수_터널', 'the cosmos': '우주', 'bystanders': '손님', 'heretics': '이단자', 'train cars': '객차', 'engine cars': '기관차',
    'arkham woods': '아컴_숲', 'residents': '주민', 'suspects': '용의자', 'guests': '손님', 'catacombs': '지하묘지', 'locations': '장소',
    'otherworld locations': '이계_장소', 'ruins of carcosa': '카르코사의_폐허', 'bleak plains': '황량한_평원', 'depths of demhe': '뎀헤의_심연',
    'monsters': '괴물', 'ground floor': '1층', 'second floor': '2층', 'third floor': '3층',
    # 12-09 21:39 「시험해봐」 탁자에서 영어 더미 이름(Masks · Masked Carnevale-Goer …)을 찾아 더함 — 카드 · 조우 세트의 한국어 이름에 맞춤
    '"memory" enemies': '“기억”_적', 'abandoned locations': '버려진_장소', 'agents of yig': '이그의_권속', 'alaskan wildernesses': '알래스카_황야',
    'altered paths': '달라진_길', 'atwood farms': '애트우드_농장', 'back hall doorways': '복도_뒤편_출입구', 'backstage doorway': '무대_뒤_출입구', 'basement': '지하실',
    'basement doors': '지하실_문', "bishop's brook": '비숍의_개울', 'broods of yog-sothoth': '요그소토스의_자손', 'brotherhood': '형제단', 'burned ruins': '불에_탄_폐허',
    'casino guards': '카지노_경비원', 'chamber of secrets': '비밀의_방', 'children of paradise': '낙원의_아이들', 'city of remnants': '잔해의_도시',
    'cleanup crew': '처리반', 'congregational church': '조합_교회당', 'conspirators': '음모자', 'coterie enemies': '결사_적',
    'coterie sanctuaries': '결사_성소', 'creatures in the ice': '얼음_속의_괴수', 'crimson conspiracy': '선홍색_음모', 'cult of pnakotus': '프나코투스_사교',
    'cultist enemies': '추종자_적', 'dark cult': '어둠의_사교', 'death of stars': '별들의_죽음', 'defuse the explosives': '폭약을_해체하라', 'depths locations': '심연_장소',
    'dim streets': '어스레한_거리', 'diverging paths': '갈림길', 'drive off the mi-go': '미고를_몰아내라', 'eidolons': '환영체', 'enchanted woods': '마법_걸린_숲',
    'erratic fear': '변덕스러운_공포', 'escort the car': '차량을_호위하라', 'expedition locations': '탐사대_장소', 'facedown cards': '뒷면_카드',
    'forsaken towers': '버려진_탑', "fortune's chosen": '행운이_선택한_자', "fortune's disfavor": '행운의_냉대', 'grand bazaars': '그랜드_바자르',
    'ground-floor rooms': '1층_방', 'hideouts': '은신처', 'house in the reeds': '갈대밭에_있는_집', 'labyrinthine halls': '미궁_복도', 'leads': '실마리',
    'left behind': '남겨진_자들', 'lobby doorway': '로비_출입구', 'lost in the night': '한밤중의_실종', 'lunatic pile': '광인',
    'masked carnevale-goer': '가면을_쓴_사육제_참석자', 'masks': '가면', 'memorials of the lost': '탐사대원의_유품', 'meowsks': '고양이_가면', 'monster pile': '괴물',
    'mountainside locations': '산비탈_장소', 'mysterious stairs': '불가사의한_계단', "naomi's crew": '나오미_일당', 'new orleans': '뉴올리언즈',
    'non-restricted exhibit halls': '일반_전시실', 'nyarlathoteps': '니알라토텝', "osborn's general store": '오스본의_잡화점', 'outer fields': '외곽_벌판',
    'outer wildernesses': '바깥_황야', 'outsiders': '바깥개체', 'patient confinement': '환자_격리실', 'plan in shambles': '아수라장이_된_계획',
    'possessed enemies': '홀린_적', 'possible potential sacrifices': '잠재적_희생양_후보', 'prevent their research': '놈들의_연구를_막아라', 'props': '소품',
    'quarantine zones': '격리_구역', 'reclaim the brain': '뇌를_되찾아라', 'recover the sample': '표본을_되찾아라', 'replicating aberrations': '복제하는_변종',
    'rescue the chemist': '화학자를_구하라', 'restricted locations': '제한_구역', 'return to cult of umôrdhoth': '돌아온_우모르도스의_사교',
    'return to devourer below arkham woods': '돌아온_지하의_포식자_아컴_숲', 'riverside': '강변', 'roles': '역할', 'ruined locations': '폐허_장소', 'ruins': '유적',
    'schoolhouse': '학교_건물', 'second-floor rooms': '2층_방', 'security patrols': '보안_순찰', 'seeping nightmares': '스며_나오는_악몽',
    'shattered locations': '산산조각난_장소', 'sickening reality': '소름끼치는_현실', 'sigil-carved alcoves': '인장이_새겨진_함입부', 'silver twilight lodge': '은빛_황혼회',
    'single-sided locations': '한_면짜리_장소', 'spectral locations': '혼령계_장소', 'spiders': '거미', 'star spawn': '별의_자손', 'striking fear': '엄습하는_공포',
    'swarm of assimilation': '동화의_무리', 'the great web': '거대한_거미줄', 'the true culprit': '사건의_진상', 'uncharted locations': '미지의_장소',
    'unhallowed land': '부정한_땅', 'unvisited isle': '인적_없는_섬', 'vale locations': '골짜기_장소', 'void chimeras': '공허_키메라', 'whispering chaos': '속삭이는_혼돈',
    'wilderness': '험지', 'witch-haunted woods': '마녀에_씐_숲',
}
# 봉인 카드 스크립트의 토큰 이름 → 우리 토큰 열쇠
SEAL_TOKENS = {
    'Skull': 'skull', 'Cultist': 'cultist', 'Tablet': 'tablet', 'Elder Thing': 'elder_thing', 'Auto-fail': 'auto_fail',
    'Elder Sign': 'elder_sign', 'Bless': 'bless', 'Curse': 'curse', 'Frost': 'frost', 'Blood': 'blood',
    '+1': '+1', '0': '0', '-1': '-1', '-2': '-2', '-3': '-3', '-4': '-4', '-5': '-5', '-6': '-6', '-7': '-7', '-8': '-8',
}
CARD_FLAGS = {'permanent': '영구', 'startsInPlay': '시작: 플레이 영역', 'startsInHand': '시작: 손'}
# 탁자가 쓰는 그림: 우리 이름 → SCED 토큰 상자(TokenSource)의 이름. 단서 · 파멸은 한 토큰의 앞 · 뒤.
TOKEN_SOURCE = 'objects/TokenSource.124381'
TOKEN_IMAGES = {'damage': 'Damage', 'horror': 'Horror', 'resource': 'Resource', 'action': 'UniversalActionAbilityToken'}
CHAOS_ASSETS = {
    'token-p1': '+1', 'token-0': '0', 'token-m1': '-1', 'token-m2': '-2', 'token-m3': '-3', 'token-m4': '-4', 'token-m5': '-5',
    'token-m6': '-6', 'token-m7': '-7', 'token-m8': '-8', 'token-skull': 'skull', 'token-cultist': 'cultist', 'token-tablet': 'tablet',
    'token-elder': 'elder_thing', 'token-red': 'auto_fail', 'token-blue': 'elder_sign', 'token-bless': 'bless', 'token-curse': 'curse',
    'token-frost': 'frost',
}


def load(path):
    with open(path, encoding='utf-8') as handle:
        return json.load(handle)


def read(path):
    with open(path, encoding='utf-8') as handle:
        return handle.read()


def notes_of(obj, json_path):
    """오브젝트의 GMNotes(JSON 글이거나 옆에 따로 둔 .gmnotes 파일)를 dict 로."""
    raw = obj.get('GMNotes')
    side = json_path[:-5] + '.gmnotes'
    if not raw and os.path.exists(side):
        raw = read(side)
    try:
        value = json.loads(raw) if raw else {}
    except ValueError:
        value = {}
    return value if isinstance(value, dict) else {}


def script_of(obj, json_path):
    side = json_path[:-5] + '.ttslua'
    return obj.get('LuaScript') or (read(side) if os.path.exists(side) else '')


def modifier_text(value):
    if value == UNKNOWN_MODIFIER:
        return 'X'
    return ('+' if value > 0 else '') + str(value)


# ── 그림 · 글꼴 ──
def token_image(sced, name):
    found = glob.glob(os.path.join(sced, TOKEN_SOURCE, name + '.*.json'))
    return load(found[0])['CustomImage'] if found else {}


def build_assets(sced):
    ui = {item['Name']: item['URL'] for item in load(os.path.join(sced, 'modsettings', 'CustomUIAssets.json'))}
    clue = token_image(sced, 'ClueDoom')
    assets = {name: token_image(sced, source).get('ImageURL', '') for name, source in TOKEN_IMAGES.items()}
    assets.update({'clue': clue.get('ImageURL', ''), 'doom': clue.get('ImageSecondaryURL', '')})
    assets['chaos'] = {ours: ui[theirs] for theirs, ours in CHAOS_ASSETS.items() if theirs in ui}
    return assets


# ── 카드 ──
def use_line(use):
    kind = USE_TYPES.get(use.get('type'), use.get('type') or '토큰')
    if use.get('countPerInvestigator'):
        return '사용: %s 조사자당 %d' % (kind, use['countPerInvestigator'])
    return '사용: %s %d' % (kind, use.get('count') or 0)


def seal_line(source):
    """봉인 카드의 스크립트(VALID_TOKENS · INVALID_TOKENS · MAX_SEALED)를 「봉인: …」 줄로. 봉인 카드가 아니면 빈 글."""
    if 'CardsThatSealTokens' not in source:
        return ''
    tokens = []
    for name, table in (('VALID_TOKENS', 'valid'), ('INVALID_TOKENS', 'invalid')):
        found = re.search(name + r'\s*=\s*\{([^}]*)\}', source)
        names = re.findall(r'\["([^"]+)"\]', found.group(1)) if found else []
        tokens.append('|'.join(SEAL_TOKENS[item] for item in names if item in SEAL_TOKENS))
    limit = re.search(r'MAX_SEALED\s*=\s*(\d+)', source)
    line = '봉인: ' + (tokens[0] or '아무거나')
    line += ' 제외 ' + tokens[1] if tokens[1] else ''
    return line + (' 최대 ' + limit.group(1) if limit else '')


def redraw_line(source):
    """뽑은 토큰을 무르고 다시 뽑는 카드의 스크립트를 「다시 뽑기: …」 줄로. 아니면 빈 글."""
    # 토큰 목록을 함수 안에서 그때그때 정하는 카드(들여쓴 VALID_TOKENS)는 읽지 않는다 — 손으로 적는다.
    if 'CardsThatRedrawTokens' not in source or re.search(r'^\s+VALID_TOKENS\s*=', source, re.M):
        return ''
    tokens = []
    for name in ('VALID_TOKENS', 'INVALID_TOKENS'):
        found = re.search(r'^' + name + r'\s*=\s*\{([^}]*)\}', source, re.M)
        names = re.findall(r'\["([^"]+)"\]', found.group(1)) if found else []
        tokens.append('|'.join(SEAL_TOKENS[item] for item in names if item in SEAL_TOKENS))
    return '다시 뽑기: ' + (tokens[0] or '아무거나') + (' 제외 ' + tokens[1] if tokens[1] else '')


def script_lines(sced, name):
    """카드에 달린 스크립트 하나: 봉인 설정뿐이면 「봉인」 줄만, 그 밖의 동작이 있으면 「스크립트」 줄도(아직 손으로 하는 것)."""
    path = os.path.join(sced, 'src', name + '.ttslua')
    source = read(path) if os.path.exists(path) else ''
    known = [line for line in (seal_line(source), redraw_line(source)) if line]
    lines = list(known)
    if not known or 'function' in source:
        lines.append('스크립트: %s' % name.split('/')[-1])
    return lines


def card_lines(sced, notes, script):
    lines = [use_line(use) for use in notes.get('uses') or [] if isinstance(use, dict)]
    lines += [line for flag, line in CARD_FLAGS.items() if notes.get(flag)]
    elder = notes.get('elderSignEffect')
    if isinstance(elder, dict) and 'modifier' in elder:
        lines.append('고대 표식: %s' % modifier_text(elder['modifier']))
    if notes.get('handModifier'):
        lines.append('손 크기: %s' % modifier_text(notes['handModifier']))
    for name in REQUIRE.findall(script or ''):
        if name.startswith('playercards/cards/') or name == 'playercards/CardsThatSealTokens':
            lines += script_lines(sced, name)
    return lines


def build_cards(sced):
    cards = {}
    for path in glob.glob(os.path.join(sced, 'objects', 'AllPlayerCards.*', '**', '*.json'), recursive=True):
        obj = load(path)
        notes = notes_of(obj, path)
        code = str(notes.get('id') or '')
        lines = card_lines(sced, notes, script_of(obj, path)) if code else []
        if lines:
            cards.setdefault(code, [])
            cards[code] += [line for line in lines if line not in cards[code]]
    return cards


# ── 시나리오 ──
def selector_lines(downloads, name):
    """난이도 고르개 스크립트에서 난이도별 주머니를 읽는다."""
    path = os.path.join(downloads, 'src', name + '.ttslua')
    if not os.path.exists(path):
        return []
    lines = []
    for english, korean in DIFFICULTIES.items():
        match = re.search(english + r"\s*=\s*\{\s*token\s*=\s*\{([^}]*)\}", read(path))
        tokens = [BAG_TOKENS.get(item, item) for item in re.findall(r"'([^']+)'", match.group(1))] if match else []
        if tokens:
            lines.append('주머니 %s: %s' % (korean, ' '.join(tokens)))
    return lines


def reference_lines(notes):
    lines = []
    for side, korean in SIDES.items():
        for name, token in REFERENCE_TOKENS.items():
            entry = ((notes.get('tokens') or {}).get(side) or {}).get(name)
            if isinstance(entry, dict) and 'modifier' in entry:
                lines.append('토큰 %s %s: %s' % (korean, token, modifier_text(entry['modifier'])))
    return lines


def walk(folder):
    """상자 폴더 안의 오브젝트(JSON)를 모두 돌려준다: (경로, 오브젝트)."""
    for path in glob.glob(os.path.join(folder, '**', '*.json'), recursive=True):
        try:
            yield path, load(path)
        except ValueError:
            continue


def deck_cards(obj, json_path):
    """덱 오브젝트에 든 카드 번호들(맨 위부터)."""
    codes = []
    for name in obj.get('ContainedObjects_order') or []:
        card_path = os.path.join(json_path[:-5], name + '.json')
        if os.path.exists(card_path):
            code = str(notes_of(load(card_path), card_path).get('id') or '')
            if code:
                codes.append(code)
    return codes


def pile_line(obj, json_path):
    """이름 붙은 덱(조우 덱 · 주요사건 · 주요목적 말고)은 탁자의 「더미」가 된다: 「세팅: 더미 <이름>: <카드들>」. 아니면 빈 글."""
    nickname = (obj.get('Nickname') or '').strip()
    if obj.get('Name') not in DECK_OBJECTS or not nickname or PILE_SKIP.search(nickname):
        return ''
    codes = deck_cards(obj, json_path)
    # 같은 카드 여러 장(따로 둔 약점 · 재앙 사본)이나 두 장짜리 묶음(장소 판본 쌍)은 더미가 아니다.
    if len(set(codes)) < PILE_MIN_KINDS:
        return ''
    name = PILE_NAMES.get(nickname.lower(), nickname.replace(' ', '_'))
    return '세팅: 더미 %s: %s' % (name, '|'.join(codes)) if codes else ''


def number_piles(lines):
    """한 시나리오에 같은 이름의 더미가 둘 이상이면 뒤의 것에 _2, _3 … 을 붙인다(서로 다른 덱이 한 더미로 합쳐지지 않게)."""
    seen = {}
    out = []
    for line in lines:
        found = re.match(r'^(세팅: 더미 )(\S+)(: .+)$', line)
        if found:
            seen[found.group(2)] = seen.get(found.group(2), 0) + 1
            count = seen[found.group(2)]
            line = found.group(1) + found.group(2) + ('_%d' % count if count > 1 else '') + found.group(3)
        out.append(line)
    return out


def scenario_box(downloads, box_path):
    """시나리오 상자 하나: 참조 카드 번호들과 구문 줄들. 참조 카드가 둘인 상자(바위에 새겨져 있나니)는 두 번호 모두에 같은 줄을 적는다."""
    folder = box_path[:-5]
    references = []
    lines = []
    for path, obj in walk(folder):
        notes = notes_of(obj, path)
        if notes.get('type') == 'ScenarioReference' and notes.get('id'):
            if not references:
                lines += reference_lines(notes)
            references.append(str(notes['id']))
        lines += [line for line in [pile_line(obj, path)] if line]
        for name in REQUIRE.findall(script_of(obj, path)):
            if name.startswith('DifficultySelectors/'):
                lines += selector_lines(downloads, name)
            elif '/' in name and not name.startswith(('playercards/', 'core/', 'util/')) and 'CampaignLog' not in name:
                lines.append('스크립트: %s' % name.split('/')[-1])
    unique = []
    for line in lines:
        if line not in unique:
            unique.append(line)
    return references, number_piles(unique)


def inherited_selector(downloads, box_path):
    """시나리오 상자에 난이도 고르개가 없으면 그 캠페인의 고르개를 쓴다(혼돈 주머니는 캠페인을 시작할 때 한 번 정하므로 첫 시나리오 상자에만 들어 있다)."""
    root = os.path.join(downloads, 'decomposed')
    parts = os.path.relpath(box_path, root).split(os.sep)
    campaign = os.path.join(root, *parts[:2])
    for path in sorted(glob.glob(os.path.join(campaign, '**', '*.json'), recursive=True)):
        try:
            names = REQUIRE.findall(script_of(load(path), path))
        except ValueError:
            continue
        for name in names:
            if name.startswith('DifficultySelectors/'):
                return selector_lines(downloads, name)
    return []


def box_paths(downloads):
    """상자 JSON 경로들. 원판 캠페인이 「Return to …」보다 먼저 오게 한다(같은 참조 카드는 먼저 온 쪽을 쓴다)."""
    paths = glob.glob(os.path.join(downloads, 'decomposed', '**', '*.json'), recursive=True)
    return sorted(paths, key=lambda path: ('Return to' in path or 'Returnto' in path, path))


# 「돌아온 …」 상자의 시나리오는 본편과 참조 번호가 같다 — 열쇠 앞에 return: 을 붙여 따로 둔다(tools/build_sced.py 와 같은 약속).
RETURN_FOLDER = 'Return to'
RETURN_KEY = 'return:'


def build_scenarios(downloads):
    scenarios = {}
    for path in box_paths(downloads):
        try:
            obj = load(path)
        except ValueError:
            continue
        if notes_of(obj, path).get('type') != 'ScenarioBox' or not os.path.isdir(path[:-5]):
            continue
        references, lines = scenario_box(downloads, path)
        if references and not any(line.startswith('주머니') for line in lines):
            lines += inherited_selector(downloads, path)
        for reference in references:
            key = (RETURN_KEY if RETURN_FOLDER in path else '') + reference
            if lines and key not in scenarios:
                scenarios[key] = list(lines)
    return scenarios


# 손으로 더미를 적은 시나리오는 TTS 에서 읽은 더미 줄을 버린다(손으로 적은 것이 우선).
PILE_PREFIX = '세팅: 더미'
# 더미를 만드는 줄(뽑기 · 빼기 · 섞기 같은 더미 조작 줄은 아니다)
MAKES_PILE = re.compile(r'^세팅: 더미 \S+( 둘 중 하나)?: ')
# auto_manual.json 에 이 줄을 적으면 그 시나리오는 TTS 에서 읽은 더미 줄을 쓰지 않는다(구문 줄이 아니라 도구에게 하는 말).
NO_PILES = '!더미'


# auto_manual.json 에서 「@스크립트 이름」 열쇠는 그 스크립트가 달린 카드 모두에 적는다(「스크립트: 이름」 줄을 그 줄들로 바꾼다).
SCRIPT_KEY = '@'
# 손으로 구문을 적은 카드 · 시나리오는 「아직 손으로 하는 것」 표시(스크립트 줄)를 뗀다.
SCRIPT_PREFIX = '스크립트: '


def replace_script(bucket, name, lines):
    marker = '스크립트: ' + name
    for kept in bucket.values():
        if marker in kept:
            kept[kept.index(marker) : kept.index(marker) + 1] = [line for line in lines if line not in kept]


# ── 카드 글(영어 원문 text_en)에서 구문 줄 만들기 ──
# 12-09 23:00 망령 「폭로 무기/주문 공격은 작업해보고 · 능력치 상시 상승하는 계통의 카드들은 구문 넣어서 자동화 되는지」:
# 카드마다 손으로 적지 않고, 꼴이 정해진 글(「You get +1 [willpower].」 · 「[action] Spend 1 ammo: Fight. …」 · 「Revelation - Test [agility] (3). …」)만
# 아래 표로 읽어 줄을 만든다. 읽지 못하는 문장이 하나라도 있으면 그 능력은 만들지 않는다(틀린 자동화보다 손이 낫다).
# 같은 종류의 줄이 이미 있는 카드(SCED · auto_manual.json)는 건드리지 않는다.
SKILL_WORDS = {'willpower': '의지', 'intellect': '지식', 'combat': '힘', 'agility': '민첩'}
POOL_WORDS = {'health': '체력', 'sanity': '정신력'}
TEST_WORDS = {'Fight': '전투', 'Investigate': '조사', 'Evade': '회피'}
DURING_WORDS = {'investigating': '조사', 'attacking': '전투', 'evading': '회피'}
TAKE_WORDS = {'damage': '피해', 'horror': '공포'}
SYMBOL_SENTENCE = re.compile(r'^If an? \[skull\].*symbol is revealed during this (?:attack|investigation|evasion attempt|evasion|skill test|test), take (\d) (damage|horror)\.$')
STAT_PART = re.compile(r'^([+-]\d) (?:\[(willpower|intellect|combat|agility)\]|(health|sanity))$')
STAT_LINE = re.compile(r'^You get (.+?)(?: while (investigating|attacking|evading))?\.$')
EXTRA_ACTION = 'You may take an additional action during your turn.'
# 12-15 16:03 망령 「위니 약점의 '이 능력 아이콘은 당신의 능력값에 더하는 대신 뺍니다'가 적용이 안 돼요」 · 「어맨다 … 약점도」: 판정에 올리면 아이콘만큼 빼는 카드.
NEGATIVE_ICONS = "This skill's icons subtract from your skill value instead of adding to it."
# 12-15 16:13 망령 「'이 카드를 다른 카드에 부착합니다' 같은 효과 처리도 … '다른 카드에 부착'하는 효과 있는 카드에만」: 사건 · 재앙 · 기술 카드의 「Attach … to an asset / enemy / it」 문장.
# 장소 · 주요사건 · 뒷면으로 붙이기(facedown — 배낭 같은 자산의 일)는 빼고, 「Attached …」(붙은 동안의 글)는 동사가 아니라 읽지 않는다.
# 12-15 16:27 망령 「기본 약점이 부채라면 시작할 때 자원 3개 들고 시작하도록 … 은근히 까먹기 쉬운 거라」: 시작 자원을 바꾸는 영구 카드(부채 · 하루 벌어 하루 살기).
START_RESOURCES = re.compile(r'^You (?:start|begin) each game with (\d) (fewer|additional) resources?\.$')
ATTACH_TO = re.compile(r'\b[Aa]ttach\b(?!ed)[^.]*?\bto\b\s+([^.,;]*)')
ATTACH_SKIP = ('location', 'agenda', 'act', 'victory')
ATTACH_TYPES = ('event', 'treachery', 'skill')
# 12-14 (테스트 플레이 — 회합 「자욱한 안개」가 붙어도 조사 난이도가 그대로였다): 장소에 붙는 카드의 「붙은 장소 장막값 +N」. 조건 없는 이 두 꼴만 읽는다.
ATTACH_SHROUD = (
    re.compile(r'^Attached location gets \+(\d) shroud\.$'),
    re.compile(r'^While .+ is attached to a location, that location gets \+(\d) shroud\.$'),
)
ACT_LINE = re.compile(r'^\[(?:action|(fast))\](?: ([^:]+))?: <b>(Fight|Investigate|Evade)\.</b> ?(.*)$')
# 「Exhaust X and spend 1 ammo」처럼 비용이 둘인 것은 읽지 않는다(하나만 치르는 단추가 되면 틀린다 — 12-10 순찰 경찰 2레벨에서 찾음).
COST_LINES = (
    (re.compile(r'^Spend 1 (\w+)$'), lambda found: ['필요 토큰 > 0', '토큰 -1'], lambda found: found.group(1)),
    (re.compile(r'^Exhaust (?!.* and )'), lambda found: ['필요 준비됨', '소진'], lambda found: '소진'),
    (re.compile(r'^Discard (?!.* and )'), lambda found: ['이 카드 버리기'], lambda found: '버림'),
)
COST_NAMES = {'ammo': '탄약', 'arrow': '화살', 'arrows': '화살', 'charge': '충전', 'charges': '충전', 'supply': '보급품', 'supplies': '보급품', 'secret': '비밀', 'secrets': '비밀'}
# 행동 능력의 문장 하나 → 그 행동 줄에 더할 것들. 끝의 「(if …, instead)」 같은 괄호 조건은 떼고 기본 값만 읽는다(참고 줄을 단다).
ACT_SENTENCES = (
    (re.compile(r'^You get \+(\d) \[(\w+)\] (?:for this (?:attack|investigation|evasion|evasion attempt|test)(?: and deal \+(\d) damage)?|and deal \+(\d) damage for this attack)\.$'),
     lambda found: ['보정 +' + found.group(1)] + (['추가 피해 +' + (found.group(3) or found.group(4))] if found.group(3) or found.group(4) else [])),
    (re.compile(r'^This attack uses \[(\w+)\] instead of \[combat\](?: and deals \+(\d) damage)?\.$'),
     lambda found: ['능력 ' + SKILL_WORDS[found.group(1)]] + (['추가 피해 +' + found.group(2)] if found.group(2) else [])),
    (re.compile(r'^(?:This investigation uses|You investigate using|Investigate using) \[(\w+)\] instead of \[intellect\]\.$'),
     lambda found: ['능력 ' + SKILL_WORDS[found.group(1)]]),
    (re.compile(r'^This evasion attempt uses \[(\w+)\] instead of \[agility\]\.$'), lambda found: ['능력 ' + SKILL_WORDS[found.group(1)]]),
    (re.compile(r'^(?:This attack deals|You deal) \+(\d) damage(?: for this attack)?\.$'), lambda found: ['추가 피해 +' + found.group(1)]),
    (re.compile(r'^Your location gets -(\d) shroud for this investigation\.$'), lambda found: ['장막 -' + found.group(1)]),
    (re.compile(r'^If you succeed,? (?:you )?discover (\d) additional clues? at (?:your|that|this) location\.$'),
     lambda found: ['추가 단서 +' + found.group(1)]),
    (SYMBOL_SENTENCE, lambda found: ['기호면 ' + TAKE_WORDS[found.group(2)] + ' +' + found.group(1)]),
    # 자물쇠 따개 · 주의 돌리기: 「Add your [agility] value to your skill value for this investigation.」(사건은 event_test_lines 가 먼저 읽는다)
    (re.compile(r'^Add your \[(\w+)\](?: value)? to your skill value for this (?:attack|evasion attempt|investigation)\.$'),
     lambda found: ['능력 더하기 ' + SKILL_WORDS[found.group(1)]]),
    # 12-16 23:51 망령 「이런건 구현 못해?」: 자동 성공(맞대결 · 원 투 펀치) · 카드대로 정하는 난이도(해석된 현실 · 유물 발굴)
    (re.compile(r'^This attack deals \+(\d) damage and is automatically successful\.$'), lambda found: ['추가 피해 +' + found.group(1), '자동 성공']),
    (re.compile(r'^You automatically succeed and deal \+(\d) damage for this attack\.$'), lambda found: ['추가 피해 +' + found.group(1), '자동 성공']),
    (re.compile(r'^The difficulty of this skill test is equal to the highest shroud value among revealed locations in play\.$'), lambda found: ['난이도 가장 높은 장막']),
    (re.compile(r'^The difficulty of this skill test is equal to .+\.$'), lambda found: ['난이도 손으로']),
    # 야근 · 쓸어버리자고 · 슬쩍 지나가다: 판정을 열 때 받는 자원(playAct 가 판정 앞에 한다)
    (re.compile(r'^When this action begins, gain (\d) resources\.$'), lambda found: ['자원 +' + found.group(1)]),
)
# 조건이 붙은 덤(「If you succeed by 2 or more, this attack deals +1 damage.」 같은 것): 줄은 만들되 덤은 빼고 참고 줄을 단다.
ACT_SOFT = re.compile(r'^If (?:you succeed by|the attacked enemy is|you have no resources).*deals? \+\d damage\.$')
# 폭로의 문장 하나 → 폭로 줄의 일들. 「Test [x] (n).」 뒤의 실패 문장은 앞 판정에 붙는다.
# 12-19: 「Test [x] (X), where X is …」 — 탁자가 셀 수 있는 X(js/auto.js DIFFICULTY_COUNTS).
X_COUNTS = {
    "your location's shroud value": '장소 장막',
    'the shroud value of your location': '장소 장막',
    "equal to your location's shroud value": '장소 장막',
    "your location's printed shroud": '장소 장막 인쇄',
    'your alarm level': '경보',
    'the number of cards in your hand': '손 장수',
    'the amount of horror on your investigator': '공포',
    '1 more than the current act number': '주요목적 단계 +1',
    'the amount of doom in play': '판 파멸',
}
REVEAL_SENTENCES = (
    # 12-19 「계속」(폭로 줄 없는 재앙): 조사자마다 · 같은 장소 조사자마다(판정이 없는 일만).
    (re.compile(r'^Each investigator loses (\d) resources?\.$'), lambda found: ['조사자마다: 자원 -' + found.group(1)]),
    (re.compile(r'^Each investigator at your location loses (\d) actions?\.$'), lambda found: ['같은 장소 조사자마다: 행동 -' + found.group(1)]),
    (re.compile(r"^Discard the top (\d) cards of each investigator's deck\.$"), lambda found: ['조사자마다: 덱 버리기 ' + found.group(1)]),
    (re.compile(r'^Test \[(\w+)\] \((\d+|X)\)\.$'), lambda found: ['판정 ' + SKILL_WORDS[found.group(1)] + ' ' + found.group(2)]),
    (re.compile(r'^Test \[(\w+)\] \(X\), where X is (.+?)\.$'),
     lambda found: ['판정 ' + SKILL_WORDS[found.group(1)] + ' X = ' + X_COUNTS[found.group(2)]] if found.group(2) in X_COUNTS else None),
    (re.compile(r'^For each point you fail by, take 1 (damage|horror)\.$'), lambda found: ['실패하면 모자란 만큼 ' + TAKE_WORDS[found.group(1)]]),
    # 12-19: 가장 가까운 파멸 없는 적 · 내 장소의 그 특성 적마다 파멸 · 가장 가까운 장소의 범람 · 내 장소에 단서.
    (re.compile(r'^Place (\d) doom on the nearest (non-\[\[Elite\]\] )?enemy with no doom on it\.$'),
     lambda found: ['가까운 적 파멸 +' + found.group(1) + ' 파멸 없는' + (' 정예 빼고' if found.group(2) else '')]),
    (re.compile(r'^Place (\d) doom on each \[\[([\w ]+)\]\] enemy at your location\.$'), lambda found: ['같은 장소 특성 적 파멸 +' + found.group(1) + ' ' + found.group(2)]),
    (re.compile(r'^Increase the flood level of the nearest (?:eligible location|location that can have its flood level increased)\.$'), lambda found: ['가까운 장소 범람 올리기']),
    (re.compile(r'^Discard (\d) cards? at random from your hand\.$'), lambda found: ['손 무작위 버리기 ' + found.group(1)]),
    (re.compile(r'^Place (\d) clues on your location(?: <i>\(from the token pool\)</i>)?\.$'), lambda found: ['내 장소 단서 +' + found.group(1)]),
    (re.compile(r'^Place (\d) of your clues on your location, taking 1 horror for each clue you cannot place\.$'), lambda found: ['단서 놓기 ' + found.group(1) + ' 모자란 만큼 공포']),
    (re.compile(r'^Take 1 (damage|horror) for each point you fail by\.$'), lambda found: ['실패하면 모자란 만큼 ' + TAKE_WORDS[found.group(1)]]),
    (re.compile(r'^If you fail, take (\d) (?:direct )?(damage|horror) and discard (\d) cards? at random from your hand\.$'),
     lambda found: ['실패하면 ' + TAKE_WORDS[found.group(2)] + ' +' + found.group(1), '실패하면 손 무작위 버리기 ' + found.group(3)]),
    (re.compile(r'^If you fail, take (\d) (damage|horror)(?: and (\d) (damage|horror))?\.$'),
     lambda found: ['실패하면 ' + TAKE_WORDS[found.group(2)] + ' +' + found.group(1)]
     + (['실패하면 ' + TAKE_WORDS[found.group(4)] + ' +' + found.group(3)] if found.group(3) else [])),
    (re.compile(r'^(?:[A-Z][a-z]+ [A-Z][a-z]+ takes|Take) (\d) (?:direct )?(damage|horror)(?: and (\d) (?:direct )?(damage|horror))?\.$'),
     lambda found: [TAKE_WORDS[found.group(2)] + ' +' + found.group(1)] + ([TAKE_WORDS[found.group(4)] + ' +' + found.group(3)] if found.group(3) else [])),
    (re.compile(r'^Place (\d) doom on the current agenda\.$'), lambda found: ['파멸 +' + found.group(1)]),
    (re.compile(r'^This effect can cause the current agenda to advance\.$'), lambda found: []),
    (re.compile(r'^(?:Put .+ into play in|Add .+ to) your threat area\.$'), lambda found: ['위협 영역에']),
    (re.compile(r'^Put THIS into play next to the agenda deck\.$'), lambda found: ['주요사건 옆에']),
    (re.compile(r'^If you fail, (?:put THIS into play in|add THIS to) your threat area\.$'), lambda found: ['실패하면 위협 영역에']),
    (re.compile(r'^Attach (?:THIS |this card )?to your location\.$'), lambda found: ['장소에 붙이기']),
    (re.compile(r'^Discard the top (\d+) cards? of your deck\.$'), lambda found: ['덱 버리기 ' + found.group(1)]),
    # 12-16 「조사자 약점 상당수가 폭로 효과 처리가 안 된 것 같습니다」: 약점 재앙에 자주 나오는 꼴.
    (re.compile(r'^Discard cards from the top of the encounter deck until an enemy is discarded\.$'), lambda found: []),
    (re.compile(r'^Attach THIS to that enemy and spawn it at the location farthest from you\.$'), lambda found: ['조우 덱에서 적 찾기 가장 먼 장소']),
    (re.compile(r'^Attach (?:"?THIS"?) to that enemy and spawn it at a connecting location, if able\.$'), lambda found: ['조우 덱에서 적 찾기 이어진 장소']),
    (re.compile(r'^Attach THIS to the location farthest from you\.$'), lambda found: ['가장 먼 장소에 붙이기']),
    # 12-17 08:36 망령 「더더 해」: 가장 가까운 (같은 카드가 없는) 장소에 붙이기 · 조건 급증 · 자원 잃기 · 단서 내려놓기.
    (re.compile(r'^Attach (?:THIS )?to the nearest location without (?:a copy of |a )?THIS attached\.$'), lambda found: ['가까운 장소에 붙이기']),
    (re.compile(r'^If you have no clues, THIS gains surge\.$'), lambda found: ['급증 조건 단서 없음']),
    (re.compile(r'^If your location is unflooded, THIS gains surge\.$'), lambda found: ['급증 조건 범람 없음']),
    (re.compile(r'^If there are no enemies in the shadows, THIS gains surge\.$'), lambda found: ['급증 조건 그림자 적 없음']),
    (re.compile(r'^If there are no \[\[(\w+)\]\] enemies in play, THIS gains surge\.$'), lambda found: ['급증 조건 특성 적 없음 ' + found.group(1)]),
    (re.compile(r'^Lose (\d) resources?\.$'), lambda found: ['자원 -' + found.group(1)]),
    (re.compile(r'^Place (\d) of your clues on your location\.$'), lambda found: ['단서 놓기 ' + found.group(1)]),
    (re.compile(r'^Attach (?:THIS )?to the current agenda\.$'), lambda found: ['주요사건에 붙이기']),
    (re.compile(r'^Then, search the chaos bag for an \[(\w+)\] token and seal it on THIS\.$'), lambda found: ['봉인 ' + found.group(1)]),
    (re.compile(r'^Put THIS into play in your threat area, with (\d) (?:clues|horror|resources|doom) on it\.$'), lambda found: ['위협 영역에 토큰 ' + found.group(1)]),
    (re.compile(r'^Exhaust all assets you control and put THIS into play in your threat area\.$'), lambda found: ['자산 모두 소진', '위협 영역에']),
    (re.compile(r'^Discard all your resources\.$'), lambda found: ['자원 모두 버리기']),
    (re.compile(r'^For every (\d) damage on you, take 1 horror\.$'), lambda found: ['피해 ' + found.group(1) + '마다 공포 1']),
    (re.compile(r'^Add (\d) \[(curse|bless)\] tokens? to the chaos bag\.$'), lambda found: ['주머니 +' + found.group(2)] * int(found.group(1))),
    (re.compile(r'^Secretly add .+ to your hand\.$'), lambda found: ['손에 넣기']),
    (re.compile(r'^(?:Limit 1 per (?:location|investigator)|Cannot be canceled)\.$'), lambda found: []),
    # 12-19 망령 「폭로 「판에 내기 · 붙이기」 약 80장」: 같은 카드가 없을 때만 · 단서 · 조사자가 가장 많은 장소 · 무작위 · 특성 장소 · 주요목적 · 특성 적에 붙이기.
    # 「(if there is, discard THIS and it gains surge instead)」 · 「Otherwise, THIS gains surge.」는 reveal_line 이 먼저 한 꼴로 고른다(REVEAL_SAME).
    (re.compile(r'^(?:Put THIS into play in|Add THIS to) your threat area if there is no (?:other )?copy of (?:THIS|it) in (?:your threat area|play)( \(if there is, discard THIS and it gains surge instead\))?\.$'),
     lambda found: ['위협 영역에 (같은 카드 없으면' + (', 아니면 급증' if found.group(1) else '') + ')']),
    (re.compile(r'^Attach (?:THIS )?to your location if there is no copy of THIS attached( \(if there is, discard THIS and it gains surge instead\))?\.$'),
     lambda found: ['장소에 붙이기 (같은 카드 없으면' + (', 아니면 급증' if found.group(1) else '') + ')']),
    (re.compile(r"^Add THIS to any investigator's threat area\.$"), lambda found: ['위협 영역에', '알림 다른 조사자의 위협 영역에 두어도 돼요(카드를 끌어 옮겨 주세요)']),
    (re.compile(r'^Attach (?:THIS )?to the location with the most (investigators|clues), and without (?:a copy of |a )?THIS attached\.$'),
     lambda found: ['붙이기 ' + ('조사자' if found.group(1) == 'investigators' else '단서') + ' 가장 많은 장소']),
    (re.compile(r'^(?:You must attach|Attach) (?:THIS )?to either the current agenda or the current act\.$'),
     lambda found: ['주요사건에 붙이기', '알림 주요목적에 붙여도 돼요(골라서 — 카드대로)']),
    (re.compile(r'^Attach (?:THIS )?to the current act\.$'), lambda found: ['주요목적에 붙이기']),
    (re.compile(r'^Attach (?:THIS )?to a random location\.$'), lambda found: ['무작위 장소에 붙이기']),
    (re.compile(r'^Place breaches on attached location until there are exactly (\d) breaches on it\.$'),
     lambda found: ['알림 붙은 장소의 균열을 ' + found.group(1) + '개로 맞춰 주세요']),
    (re.compile(r'^Attach (?:THIS )?to the nearest (?:revealed )?\[\[(\w+)\]\] location(?: without (?:a copy of )?THIS attached)?(?:, if able)?\.$'),
     lambda found: ['가까운 장소에 붙이기 특성 ' + found.group(1)]),
    (re.compile(r'^Take (\d) (damage|horror) and attach (?:THIS )?to the nearest location without (?:a copy of |a )?THIS attached\.$'),
     lambda found: [TAKE_WORDS[found.group(2)] + ' +' + found.group(1), '가까운 장소에 붙이기']),
    (re.compile(r'^Place (\d) doom on THIS\.$'), lambda found: ['알림 붙인 이 카드에 파멸 ' + found.group(1) + '개를 놓아 주세요']),
    (re.compile(r'^If attached location is flooded, THIS gains surge\.$'), lambda found: ['알림 붙은 장소가 범람해 있으면 급증 — 조우 카드를 한 장 더 뽑아 주세요']),
    (re.compile(r'^If there are no clues on your location, THIS gains surge\.$'), lambda found: ['급증 조건 장소 단서 없음']),
    (re.compile(r'^Attach (?:THIS )?to your location, then place (\d) doom on that location\.$'), lambda found: ['장소에 붙이기', '내 장소 파멸 +' + found.group(1)]),
    (re.compile(r'^Attach (?:THIS )?to your location or a connecting location\.$'), lambda found: ['장소에 붙이기', '알림 이어진 장소에 붙여도 돼요(카드를 끌어 옮겨 주세요)']),
    (re.compile(r'^If THIS would leave play, set it aside, out of play\.$'), lambda found: []),
    (re.compile(r'^If you are poisoned, THIS gains surge\.$'), lambda found: ['알림 중독 상태면 급증 — 조우 카드를 한 장 더 뽑아 주세요']),
    (re.compile(r'^Attach (?:THIS )?to the nearest \[\[([\w ]+)\]\] enemy\.$'), lambda found: ['가까운 특성 적에 붙이기 ' + found.group(1)]),
    (re.compile(r'^Limit 1 per enemy\.$'), lambda found: []),
    (re.compile(r'^If you cannot, THIS gains surge\.$'), lambda found: [REVEAL_OR_SURGE]),
    (re.compile(r'^For each point you fail by, you must (?:either )?(?:\(choose one\):? ?|: ?)?(.+?),? or (.+)\.$', re.I), lambda found: fail_choice(found, True)),
    (re.compile(r'^If you fail,? you must either (?:\(choose one\):? ?|: ?)?(.+?),? or (.+)\.$', re.I), lambda found: fail_choice(found, False)),
)
SENTENCE_END = re.compile(r'(?<=\.)\s+(?=[A-Z])')
# 앞 줄(붙이기)에 「아니면 급증」을 다는 표시 — reveal_line 이 앞 줄에 붙인다.
REVEAL_OR_SURGE = '#아니면 급증'
# 같은 뜻의 다른 꼴 → 표의 한 꼴(같은 카드가 있으면 급증).
REVEAL_SAME = (
    (re.compile(r'^(Place \d of your clues on your location)\. For each clue you cannot place, take 1 horror\.$'), r'\1, taking 1 horror for each clue you cannot place.'),
    (re.compile(r'^(Put THIS into play in your threat area if there is no copy of it in your threat area)\. Otherwise, (?:this card|THIS) gains surge\.$'),
     r'\1 (if there is, discard THIS and it gains surge instead).'),
    (re.compile(r'^If there is already a copy of THIS in your threat area, this card gains surge\. Otherwise, put this card into play in your threat area\.$'),
     'Put THIS into play in your threat area if there is no copy of THIS in your threat area (if there is, discard THIS and it gains surge instead).'),
)
PARENS = re.compile(r' \([^)]*\)')


def sentences(text):
    return [part.strip() for part in SENTENCE_END.split(text.strip()) if part.strip()]


def read_sentences(parts, table):
    """문장들을 표로 읽는다 — 하나라도 못 읽으면 None."""
    out = []
    for part in parts:
        for pattern, build in table:
            found = pattern.match(part)
            if found:
                made = build(found)
                if made is None:
                    return None
                out += made
                break
        else:
            return None
    return out


def stat_lines(line):
    found = STAT_LINE.match(line)
    if not found:
        return []
    during = ' ' + DURING_WORDS[found.group(2)] + ' 중' if found.group(2) else ''
    out = []
    for part in found.group(1).split(' and '):
        stat = STAT_PART.match(part)
        if not stat:
            return []
        word = SKILL_WORDS.get(stat.group(2)) or POOL_WORDS[stat.group(3)]
        out.append('능력치: ' + word + ' ' + stat.group(1) + during)
    return out


# 12-16 23:37 망령 「텍스트 정돈 읽을 수 있으면 굵은 글씨로 전투/조사/회피 이런 거 적으면 그 판정 실행시켜주는 건 가능하지 않을까요?」:
# 굵은 Fight. · Investigate. · Evade. 가 있는 능력은 다 판정 단추를 단다 — 읽힌 조각(보정 · 능력 바꾸기 · 덤 피해)만 꾸미고, 못 읽은 문장은 참고 줄(손으로).
# 못 읽는 비용(둘인 비용 · 「1-5 ammo」 · 조건)은 반만 치르면 틀리니(12-10 순찰 경찰) 치르지 않고 단추 이름에 「비용은 손으로」.
COST_BY_HAND = '비용은 손으로'


def act_line(line):
    """(줄, 조건이 붙은 덤이 있나, 못 읽은 문장이 있나) — 꼴이 아니면 None."""
    found = ACT_LINE.match(line)
    if not found:
        return None
    fast, cost, test, rest = bool(found.group(1)), found.group(2) or '', TEST_WORDS[found.group(3)], found.group(4)
    effects, note = (['신속'] if fast else []), ''
    for pattern, build, name in COST_LINES:
        matched = pattern.match(cost)
        if matched:
            effects, note = effects + build(matched), name(matched)
    if cost and not note:
        note = COST_BY_HAND
    plain = PARENS.sub('', rest)
    every = sentences(plain)
    firm = [part for part in every if not ACT_SOFT.match(part)]
    parts, missed = read_each(firm, ACT_SENTENCES)
    label = test + (' (' + COST_NAMES.get(note, note) + ')' if note else '')
    return '행동 ' + label + ': ' + '; '.join([test] + effects + parts), plain != rest or len(firm) < len(every), bool(missed or note == COST_BY_HAND)


def own_name(card, text):
    """글 속의 그 카드 이름을 THIS 로 — 「Attach Sordid and Silent to your location.」 · 「Discard Frozen in Fear.」를 표 하나로 읽게."""
    name = card.get('name_en') or ''
    return text.replace(name, 'THIS') if name else text


def surge_head_line(text):
    """12-17 08:36: 「If …, THIS gains surge. Otherwise, …」 — 조건 급증만 읽고 아니면 손으로."""
    found = re.search(r'<b>Revelation</b> - ([^\n]+)', text)
    parts = sentences(found.group(1)) if found else []
    made = parts and read_sentences(parts[:1], REVEAL_SENTENCES)
    return '폭로: ' + made[0] + ' 아니면 손으로' if made and len(made) == 1 and made[0].startswith('급증 조건') and len(parts) > 1 else None


def reveal_line(text):
    found = re.search(r'<b>Revelation</b> - ([^\n]+)', text)
    if not found:
        return None
    body = found.group(1).strip()
    for pattern, same in REVEAL_SAME:
        body = pattern.sub(same, body)
    parts = read_sentences(sentences(body), REVEAL_SENTENCES)
    if parts and REVEAL_OR_SURGE in parts:
        at = parts.index(REVEAL_OR_SURGE)
        if at == 0 or not parts[at - 1].startswith('가까운 특성 적에 붙이기'):
            return None
        parts[at - 1] += ' 아니면 급증'
        del parts[at]
    return '폭로: ' + '; '.join(parts) if parts else None


# 12-17 07:59 망령 「더 자동화 할거 없나 검토」: 폭로가 판정으로 시작하는 재앙 139장이 뒤의 글 한 문장을 못 읽어 줄이 하나도 없었다 —
# 판정을 여는 것은 늘 맞으므로 판정과 그 뒤로 이어 읽히는 문장까지만 줄로 만들고, 못 읽은 뒷일은 참고 줄(카드 창 · 공개한 카드 창에 보인다)로.
REVEAL_REST = '참고: 폭로 판정 뒤의 일은 카드 글대로 손으로 해 주세요'


def reveal_head_lines(text):
    found = re.search(r'<b>Revelation</b> - ([^\n]+)', text)
    parts = sentences(found.group(1)) if found else []
    first = parts and read_sentences(parts[:1], REVEAL_SENTENCES)
    if not first or not first[0].startswith('판정 '):
        return []
    done = []
    for part in parts:
        made = read_sentences([part], REVEAL_SENTENCES)
        if made is None:
            break
        done += made
    return ['폭로: ' + '; '.join(done), REVEAL_REST]


# 12-19 망령 「남은 추가 작업 계속 진행」: 폭로 줄이 없던 「If …, A. Otherwise, B.」 재앙 — 조건을 읽으면 `만약 <조건>: A 그리고 B / 아니면: C` 한 줄.
# 갈래마다 읽히는 문장까지 일로 하고, 못 읽은 문장이 있으면 그 갈래 끝에 알림(카드대로). 조건을 못 읽으면 줄을 만들지 않는다.
# 「If X is in play, …. If X is not in play, …」처럼 둘째 문장이 첫 조건의 반대면 그것을 「아니면」으로 읽는다.
IF_SENTENCE = re.compile(r'^If (.+?), (.+)$')
OTHERWISE = re.compile(r'^Otherwise, (.+)$')
IF_CONDS = (
    (re.compile(r'^there are no \[\[([\w ]+)\]\] enemies in play$'), lambda found: '특성 적 없음 ' + found.group(1)),
    (re.compile(r'^no \[\[([\w ]+)\]\] enemies are in play$'), lambda found: '특성 적 없음 ' + found.group(1)),
    (re.compile(r'^there are no unengaged \[\[([\w ]+)\]\] enemies in play$'), lambda found: '교전 안 한 특성 적 없음 ' + found.group(1)),
    (re.compile(r'^there are 1 or more unengaged \[\[([\w ]+)\]\] enemies in play$'), lambda found: '교전 안 한 특성 적 있음 ' + found.group(1)),
    (re.compile(r'^there are no enemies in play$'), lambda found: '적 없음'),
    (re.compile(r'^there are no \[\[([\w ]+)\]\] locations in play$'), lambda found: '특성 장소 없음 ' + found.group(1)),
    (re.compile(r'^there are no clues on your location$'), lambda found: '장소 단서 없음'),
    (re.compile(r'^you have no clues$'), lambda found: '단서 없음'),
    (re.compile(r'^there is a (non-\[\[Elite\]\] )?enemy with no doom in play$'), lambda found: '파멸 없는 적 있음' + (' 정예 빼고' if found.group(1) else '')),
    (re.compile(r'^there is a \[\[([\w ]+)\]\] enemy at your location$'), lambda found: '같은 장소 특성 적 있음 ' + found.group(1)),
    (re.compile(r'^there is a location that can be flooded$'), lambda found: '범람 올릴 장소 있음'),
    (re.compile(r'^you have 1 or more clues$'), lambda found: '단서 있음'),
    (re.compile(r'^you are at an? \[\[([\w ]+)\]\] location$'), lambda found: '내 장소 특성 ' + found.group(1)),
    (re.compile(r'^you have at least (\d) horror on you$'), lambda found: '공포 ' + found.group(1) + ' 이상'),
    (re.compile(r'^you have no remaining sanity$'), lambda found: '남은 정신력 없음'),
    (re.compile(r'^you have (\d) or fewer remaining health or sanity$'), lambda found: '남은 체력 또는 정신력 ' + found.group(1) + ' 이하'),
    (re.compile(r'^you have no cards in your hand$'), lambda found: '손 없음'),
    (re.compile(r'^there is no doom in play$'), lambda found: '판 파멸 없음'),
    (re.compile(r'^no investigators are at flooded locations$'), lambda found: '범람 장소 조사자 없음'),
    (re.compile(r'^the current agenda is (\d)a or (\d)a$'), lambda found: '주요사건 ' + found.group(1) + '|' + found.group(2)),
)
IF_NAMED = re.compile(r'^([A-Z][\w\'’ .-]+?) is (not )?in play$')
# 이름이 적힌 적은 글에서 「@번호」로 바꿔 읽는다(대명사 it · he · she · him · her 도 그 적).
IF_PRONOUN = re.compile(r'\b(?:it|he|she|him|her)\b')
# 문장을 가로지르는 꼴 → 한 문장(가장 가까운 적에 파멸 + 그 적의 값으로 판정 · 가장 높은 값의 적으로 판정).
IF_SAME = (
    (re.compile(r'^Place (\d) doom on the nearest (non-\[\[Elite\]\] )?enemy with no doom on it\. If no doom was placed by this effect, (.+)$'),
     r'If there is a \2enemy with no doom in play, place \1 doom on the nearest \2enemy with no doom on it. Otherwise, \3'),
    (re.compile(r'^Place (\d) doom on each \[\[([\w ]+)\]\] enemy at your location\. If no doom was placed by this effect, (.+)$'),
     r'If there is a [[\2]] enemy at your location, place \1 doom on each [[\2]] enemy at your location. Otherwise, \3'),
    (re.compile(r"^Increase the flood level of the nearest location that can have its flood level increased\. If no location's flood level is increased by this effect, (.+)$"),
     r'If there is a location that can be flooded, increase the flood level of the nearest location that can have its flood level increased. Otherwise, \1'),
    (re.compile(r"[Ff]ind the \[\[([\w ]+)\]\] enemy nearest to you\. Place (\d) doom on that enemy and test \[(\w+)\] \(X\), where X is that enemy's (fight|evade) value\."),
     r'Place \2 doom on the nearest [[\1]] enemy and test [\3] (X) against its \4 value.'),
    (re.compile(r"[Ff]ind the \[\[([\w ]+)\]\] enemy with the highest (fight|evade) value\. Test \[(\w+)\] \(X\), where X is that enemy's \2 value\."),
     r'Test [\3] (X) against the highest \2 value among [[\1]] enemies.'),
)
STAT_WORDS = {'fight': '전투', 'evade': '회피'}
IF_SENTENCES = (
    (re.compile(r'^(?:Discard THIS,? and it|THIS) gains surge\.$'), lambda found: ['급증']),
    (re.compile(r'^Test \[(\w+)\] \(X\), where X is the number of \[\[([\w ]+)\]\] locations in play(?: \(max (\d+)\))?\.$'),
     lambda found: ['판정 ' + SKILL_WORDS[found.group(1)] + ' X = 특성 장소 수 ' + found.group(2) + (' 최대 ' + found.group(3) if found.group(3) else '')]),
    (re.compile(r'^Test \[(\w+)\] \(X\), where X is the amount of doom in play\.$'), lambda found: ['판정 ' + SKILL_WORDS[found.group(1)] + ' X = 판 파멸']),
    (re.compile(r'^Place (\d) doom on the nearest \[\[([\w ]+)\]\] enemy and test \[(\w+)\] \(X\) against its (fight|evade) value\.$'),
     lambda found: ['가까운 특성 적 파멸 +' + found.group(1) + ' ' + found.group(2),
                    '판정 ' + SKILL_WORDS[found.group(3)] + ' X = 가까운 특성 적 ' + STAT_WORDS[found.group(4)] + ' ' + found.group(2)]),
    (re.compile(r'^Test \[(\w+)\] \(X\) against the highest (fight|evade) value among \[\[([\w ]+)\]\] enemies\.$'),
     lambda found: ['판정 ' + SKILL_WORDS[found.group(1)] + ' X = 특성 적 ' + STAT_WORDS[found.group(2)] + ' 최고 ' + found.group(3)]),
    (re.compile(r'^If you fail, discard (\d) cards? from your hand at random\.$'), lambda found: ['실패하면 손 무작위 버리기 ' + found.group(1)]),
    (re.compile(r'^If you fail, lose (\d) actions?\.$'), lambda found: ['실패하면 행동 -' + found.group(1)]),
    (re.compile(r'^Lose (\d) actions?\.$'), lambda found: ['행동 -' + found.group(1)]),
    (re.compile(r'^The nearest \[\[([\w ]+)\]\] enemy readies, moves \(one location at a time\) until it reaches your location, engages you, and makes an immediate attack\.$'),
     lambda found: ['가까운 특성 적 와서 공격 ' + found.group(1)]),
    (re.compile(r'^Search the encounter deck and discard pile for an? \[\[([\w ]+)\]\] enemy, draw it, and shuffle the encounter deck\.$'),
     lambda found: ['특성 적 찾아 뽑기 ' + found.group(1)]),
    (re.compile(r'^Each investigator at a partially flooded location takes 1 horror, and each investigator at a fully flooded location takes 1 direct horror that cannot be prevented\.$'),
     lambda found: ['범람 장소 조사자마다 공포']),
    (re.compile(r'^@(\w+) readies, engages you, and attacks each investigator at your location\.$'), lambda found: ['이름 적 와서 공격 ' + found.group(1) + ' 여기 모두']),
    (re.compile(r'^Add (\d) doom to @(\w+)\.$'), lambda found: ['이름 적 파멸 +' + found.group(1) + ' ' + found.group(2)]),
    (re.compile(r'^Search the encounter deck, discard pile, and the void for @(\w+) and spawn @\1 at your location, engaged with you\.$'),
     lambda found: ['이름 적 찾아 출현 내게 ' + found.group(1)]),
    (re.compile(r'^Search the encounter deck and discard pile for @(\w+), spawn @\1 at your location, and take (\d) (damage|horror)\.$'),
     lambda found: ['이름 적 찾아 출현 여기 ' + found.group(1), TAKE_WORDS[found.group(3)] + ' +' + found.group(2)]),
    (re.compile(r'^Shuffle the encounter deck\.$'), lambda found: []),
    (re.compile(r'^Place (\d) doom on it(?: \(this can cause the current agenda to advance\))?\.$'), lambda found: ['파멸 +' + found.group(1)]),
    (re.compile(r'^Add THIS to the victory display\.$'), lambda found: ['이 카드 승점 더미로']),
    (re.compile(r'^For each point you fail by, place 1 of your clues on your location\.$'), lambda found: ['실패하면 모자란 만큼 고르기: 단서 놓기 1']),
    (re.compile(r'^Discard it and take (\d) (damage|horror)\.$'),
     lambda found: [TAKE_WORDS[found.group(2)] + ' +' + found.group(1), '알림 지금 장소를 버려 주세요(카드대로)']),
)
IF_SURGE_TAIL = re.compile(r',? and (?:THIS|it) gains surge\.$')
IF_REST = '알림 나머지 폭로 글은 카드대로 해 주세요'


def if_cond(card, text):
    """조건 글 → 「만약」의 조건(이름 적이면 번호도) · 못 읽으면 (None, None)."""
    for pattern, build in IF_CONDS:
        found = pattern.match(text)
        if found:
            return build(found), None
    named = IF_NAMED.match(text)
    code = named and pack_code_of(card, ('enemy',), named.group(1))
    if code:
        return '이름 적 ' + ('없음 ' if named.group(2) else '있음 ') + code, (named.group(1), code)
    return None, None


def if_clause(text):
    """한 갈래의 글 → 일들(읽힌 데까지 · 못 읽은 것이 있으면 끝에 알림)."""
    text = text[0].upper() + text[1:]
    surge = IF_SURGE_TAIL.search(text)
    if surge and not text.startswith(('THIS', 'Discard THIS')):
        text = text[:surge.start()] + '.'
    out = []
    for part in sentences(text):
        made = read_sentences([part], IF_SENTENCES)
        made = read_sentences([part], REVEAL_SENTENCES) if made is None else made
        # 갈래의 일은 「 그리고 」로 잇고 갈래는 「 / 아니면: 」로 가르니, 그 말이 든 일(고르기의 선택지 등)은 갈래에 넣지 않는다.
        if made is None or any(' 그리고 ' in effect or ' / ' in effect for effect in made):
            return out + [IF_REST]
        out += made
    return out + (['급증'] if surge and not text.startswith(('THIS', 'Discard THIS')) else [])


def negated(cond, other):
    return other in (cond.replace(' 없음', ' 있음', 1), cond.replace(' 있음', ' 없음', 1)) and other != cond


def if_reveal_line(card, text):
    found = re.search(r'<b>Revelation</b> - ([^\n]+)', text)
    if not found:
        return None
    body = found.group(1).strip()
    for pattern, same in IF_SAME:
        body = pattern.sub(same, body)
    parts = sentences(body)
    head = parts and IF_SENTENCE.match(parts[0])
    cond, named = if_cond(card, head.group(1)) if head else (None, None)
    if not cond:
        return None

    def mark(part):
        if not named:
            return part
        return IF_PRONOUN.sub('@' + named[1], part.replace(named[0], '@' + named[1]))

    then = if_clause(mark(head.group(2)))
    rest = [mark(part) for part in parts[1:]]
    other = rest and (OTHERWISE.match(rest[0]) or IF_SENTENCE.match(rest[0]))
    if other and other.re is IF_SENTENCE and not negated(cond, if_cond(card, other.group(1).replace('@' + (named or ('', ''))[1], (named or ('', ''))[0]))[0] or ''):
        other = None
    line = '만약 ' + cond + ': ' + ' 그리고 '.join(then)
    tail = []
    if other:
        clause = other.group(2) if other.re is IF_SENTENCE else other.group(1)
        otherwise = if_clause(' '.join([clause] + rest[1:]))
        line += ' / 아니면: ' + ' 그리고 '.join(otherwise)
    elif rest:
        tail = if_clause(' '.join(rest))
    if all(effect == IF_REST for effect in then) and (not other or all(effect == IF_REST for effect in otherwise)):
        return None
    return '폭로: ' + '; '.join([line] + tail)


# 12-19: 「Test [a] or [b] (n).」 — 어느 능력으로 할지 조사자가 고른다: `결정: 판정 a n 그리고 <뒤 일> | 판정 b n 그리고 <뒤 일>`(뒤 일은 읽히는 데까지 · 못 읽으면 알림).
TEST_OR = (
    re.compile(r'^Test \[(\w+)\] or \[(\w+)\] \((\d+|X)\)(?:, where X is (.+?))?\.$'),
    re.compile(r'^Test \[(\w+)\] \((\d+)\) or \[(\w+)\] \((\d+)\)\.$'),
)


def test_or_line(text):
    found = re.search(r'<b>Revelation</b> - ([^\n]+)', text)
    parts = sentences(found.group(1)) if found else []
    one, two = (pattern.match(parts[0]) if parts else None for pattern in TEST_OR)
    if not one and not two:
        return None
    if one and one.group(3) == 'X' and one.group(4) not in X_COUNTS:
        return None
    level = one and (one.group(3) + (' = ' + X_COUNTS[one.group(4)] if one.group(3) == 'X' else ''))
    tests = [(one.group(1), level), (one.group(2), level)] if one else [(two.group(1), two.group(2)), (two.group(3), two.group(4))]
    after = []
    for part in parts[1:]:
        made = read_sentences([part], REVEAL_SENTENCES)
        if made is None or any(' 그리고 ' in effect or ' | ' in effect for effect in made):
            after.append(IF_REST)
            break
        after += made
    options = [' 그리고 '.join(['판정 ' + SKILL_WORDS[skill] + ' ' + level] + after) for skill, level in tests]
    return '폭로: 결정: ' + ' | '.join(options)


SURGE_HAND = ' 아니면 손으로'


def refresh_if_reveals(kept, made):
    """전에 만든 「폭로: 급증 조건 … 아니면 손으로」는 「만약」 줄을 읽었으면 그것으로 바꾼다. 바꾼 수."""
    fresh = [line for line in made if line.startswith('폭로: 만약 ')]
    old = [index for index, line in enumerate(kept) if line.startswith('폭로: 급증 조건 ') and line.endswith(SURGE_HAND)]
    if not fresh or len(old) != 1:
        return 0
    kept[old[0]] = fresh[0]
    return 1


# 12-19 망령 「폭로 「판에 내기 · 붙이기」 약 80장」: 조우 덱에서 나오는 자산 · 장소의 폭로(「Put THIS into play …」)와 이름이 적힌 적에 붙는 재앙.
# 놓는 문장을 읽어야만 줄을 만들고, 뒤에 못 읽은 문장이 있으면 알림 줄(카드대로)을 단다 — 놓는 일은 늘 맞으니까.
PUT_PLAY = re.compile(r'^Put (?:THIS )?into play (?:in your play area|under your control)(?: with .+ on it)?\.$')
PUT_HERE = re.compile(r'^Put (?:THIS )?into play at your location\.$')
PUT_AT = re.compile(r'^Put (?:THIS )?into play (?:at|in) (?:the )?([A-Z][^.(]*?)\.$')
PUT_PLACE = re.compile(r'^Put (?:the )?THIS into play(?: adjacent to (?:the location from which it was drawn|your location))?(?: and (.+?))?\.$')
PUT_CODEX = re.compile(r'\s*<b>\(\[codex\] (\S+)\)</b>(?:\s*<i>\(page (\d+)\)</i>)?')
PUT_EXTRA = (
    (re.compile(r'^discard a random card from your hand$'), lambda found: ['손 무작위 버리기 1']),
    (re.compile(r'^lose (\d) resources?$'), lambda found: ['자원 -' + found.group(1)]),
    (re.compile(r'^discard the top (\d) cards of your deck$'), lambda found: ['덱 버리기 ' + found.group(1)]),
    (re.compile(r'^move to it$'), lambda found: ['이 장소로 이동']),
)
PUT_CHOICE = re.compile(r'^You must either (.+?), or (.+)\.$')
PUT_OPTIONS = {
    'place 1 doom on your location': '내 장소 파멸 +1',
    'take 2 damage': '피해 +2',
    'take 2 horror': '공포 +2',
}
NAMED_ATTACH = re.compile(r'^Attach (?:THIS )?to ([A-Z][^.,]*?)\.$')


def put_rest(card, rest):
    """놓은 뒤의 문장들 → 줄 · 못 읽은 것이 있나."""
    out, missed = [], False
    for part in rest:
        choice = PUT_CHOICE.match(part)
        if choice:
            options = [PUT_OPTIONS.get(choice.group(1)), PUT_OPTIONS.get(choice.group(2))]
            out.append('결정: ' + ' | '.join(option or '손으로' for option in options))
            continue
        made = read_sentences([part], REVEAL_SENTENCES)
        if made is None:
            missed = True
        else:
            out += made
    if missed:
        out.append('알림 「' + (card.get('name') or '') + '」의 나머지 폭로는 카드대로 해 주세요')
    return out


def reveal_put_lines(card, text):
    kind = card.get('type_code')
    found = re.search(r'<b>Revelation</b> - ([^\n]+)', own_name(card, text))
    if not found or not card.get('encounter_code'):
        return []
    body = found.group(1).strip()
    codex = PUT_CODEX.search(body)
    body = PUT_CODEX.sub('', body)
    parts = sentences(body)
    head, rest = parts[0], parts[1:]
    if kind == 'asset':
        if PUT_PLAY.match(head):
            return ['폭로: ' + '; '.join(['플레이 영역에'] + put_rest(card, rest))]
        if PUT_HERE.match(head):
            return ['폭로: ' + '; '.join(['장소에 놓기'] + put_rest(card, rest))]
        named = PUT_AT.match(head)
        codes = named and place_codes(card, named.group(1))
        if codes:
            return ['폭로: ' + '; '.join(['장소에 놓기 ' + codes] + put_rest(card, rest))]
        return []
    if kind == 'location':
        placed = PUT_PLACE.match(head)
        if not placed:
            return []
        made = []
        if placed.group(1):
            made = next((build(hit) for pattern, build in PUT_EXTRA for hit in [pattern.match(placed.group(1))] if hit), None)
        extra = (made or []) + put_rest(card, rest if made is not None else ['X'] + rest)
        if codex:
            extra.append('안내 항목 ' + codex.group(1))
        return ['판에 들어옴'] + (['폭로: ' + '; '.join(extra)] if extra else [])
    if kind == 'treachery' and not reveal_line(own_name(card, text)) and len(parts) == 1:
        named = NAMED_ATTACH.match(head)
        code = named and not named.group(1).startswith(('the nearest', 'a ', 'an ', 'your', 'the current')) and pack_code_of(card, ('enemy',), named.group(1))
        if code:
            return ['폭로: 적에 붙이기 ' + code]
    return []


HANGUL = re.compile('[가-힣]')


# 12-21 17:10 망령 「자동화 남은 것도 체크」: 2026 개정판 상자(core_2026) · 그 뒤 묶음(car · and · mig · tom · mar)은 판정 능력을 「<b>Fight</b> ([combat]).」 꼴로 적는다 —
# 옛 꼴 「<b>Fight.</b>」만 알던 표(ACT_LINE · EVENT_TEST …)가 전부 놓쳤다(마체테 · 결정타 · 허술한 감시를 틈타서 …). 읽기 전에 옛 꼴로 바꾸고, 괄호의 능력이
# 그 판정의 기본 능력이 아니면(「Evade ([combat])」) 표가 이미 아는 문장 「This attack uses [X] instead of [combat].」을 뒤에 붙인다.
NEW_ACT_FORM = re.compile(r'<b>(Fight|Investigate|Evade)</b> \(\[(willpower|intellect|combat|agility)\]\)\.')
ACT_DEFAULT_SKILL = {'Fight': 'combat', 'Investigate': 'intellect', 'Evade': 'agility'}
ACT_USES_SENTENCE = {
    'Fight': ' This attack uses [{0}] instead of [combat].',
    'Investigate': ' This investigation uses [{0}] instead of [intellect].',
    'Evade': ' This evasion attempt uses [{0}] instead of [agility].',
}


def old_act_form(text):
    def swap(found):
        test, skill = found.group(1), found.group(2)
        return '<b>' + test + '.</b>' + ('' if skill == ACT_DEFAULT_SKILL[test] else ACT_USES_SENTENCE[test].format(skill))

    return NEW_ACT_FORM.sub(swap, text)


def english_text(card):
    """영어 원문: 한국어 본문이 있는 카드는 text_en, 없는 카드(조우 카드 대부분)는 text 가 곧 원문."""
    text = card.get('text_en') or card.get('text') or ''
    return '' if HANGUL.search(text) else old_act_form(text)


# 12-09 23:45 망령 「더 공통 자동화 할만한 것들이 있는지 검토하고 넣어봐」: 글에서 세어 보니 많이 걸리는 꼴 — 적 · 재앙의 키워드(사냥꾼 304 · 냉담 111 · 급증 34),
# 적의 출현 장소(이름이 적힌 것), 기술 카드의 「성공하면 …」, 한 줄짜리 사건(자원 · 카드 · 단서), 덱에서 뽑는 약점의 폭로(폭로 줄은 위에서 이미 만든다).
KEYWORDS = {'Hunter': '사냥꾼', 'Aloof': '냉담', 'Surge': '급증', 'Massive': '거대', 'Relentless': '끈질김', 'Elusive': '달아남'}
SPAWN_LINE = re.compile(r'^<b>Spawn</b> - ((?:St\. )?[A-Z][^.\[]*)\.$')
SPAWN_SKIP = re.compile(r'^(.*whichever is nearest|Any|Engaged|Nearest|Location|The |Farthest|Your location|Connecting|Same)')
COMMIT_SENTENCES = (
    (re.compile(r'^If this (?:skill )?test is successful, (?:the performing investigator draws|draw) (\d) cards?\.$'),
     lambda found: ['성공하면 카드 뽑기 ' + found.group(1)]),
    (re.compile(r'^If this skill test is successful during an attack, that attack deals \+(\d) damage\.$'), lambda found: ['추가 피해 +' + found.group(1)]),
    (re.compile(r'^If this skill test is successful while investigating a location, discover (\d) additional clues? at that location\.$'),
     lambda found: ['추가 단서 +' + found.group(1)]),
    (re.compile(r'^If this skill test is successful, heal (\d) (damage|horror)\.$'),
     lambda found: ['성공하면 ' + TAKE_WORDS[found.group(2)] + ' -' + found.group(1)]),
    (re.compile(r'^(?:Max \d committed per skill test|Commit only to a skill test you are performing)\.$'), lambda found: []),
)
PLAY_SENTENCES = (
    (re.compile(r'^Gain (\d+) resources?\.$'), lambda found: ['자원 +' + found.group(1)]),
    (re.compile(r'^Draw (\d) cards?\.$'), lambda found: ['카드 뽑기 ' + found.group(1)]),
    (re.compile(r'^Discover (\d) clues? (?:at|in) your location\.$'), lambda found: ['단서 발견 ' + found.group(1)]),
    (re.compile(r'^Fast\.(?: Play only during your turn\.)?$'), lambda found: []),
    # 12-17 07:59: 내는 때 · 덱 규칙만 적은 문장은 탁자가 할 일이 없다(내는 때는 사람이 본다) — 이것 때문에 한 줄짜리 사건이 통째로 빠지던 것.
    (re.compile(r'^(?:Play only during your turn|Play during any \[fast\] window|This action does not provoke attacks of opportunity|Myriad|Max \d+ (?:per|committed per) [a-z ]+|[A-Z][\w.\' ]+ deck only)\.$'),
     lambda found: []),
    # 12-16 23:39 망령 「요행 같은 게 플레이가 아예 안 될 것 같은데요」: 판정 중에 내는 사건 — 지금 판정의 보정(판정 띠의 합이 따라 바뀐다).
    # 「언제」 문장은 사람이 본다(내는 때를 탁자가 막지 않는다).
    (re.compile(r'^Play when you would (?:fail|succeed at) a skill test\.$'), lambda found: []),
    (re.compile(r'^As an additional cost to play [^,]+, spend (an|\d) actions?\.$'), lambda found: ['행동 -' + ('1' if found.group(1) == 'an' else found.group(1))]),
    # 12-17 08:36 망령 「더더 해」: 내는 때 · 조건 문장(사람이 본다)과 자주 나오는 한 문장 일.
    (re.compile(r'^Play (?:only )?(?:after|when|if|as|during|before) [^.]+\.$'), lambda found: []),
    (re.compile(r'^Cancel that attack\.$'), lambda found: ['공격 취소']),
    (re.compile(r'^Cancel that card\'s revelation effect\.$'), lambda found: ['폭로 취소']),
    (re.compile(r'^Then,? take (\d) (damage|horror)\.$'), lambda found: [TAKE_WORDS[found.group(2)] + ' +' + found.group(1)]),
    (re.compile(r'^Gain (\d+) resources? and draw (\d) cards?\.$'), lambda found: ['자원 +' + found.group(1), '카드 뽑기 ' + found.group(2)]),
    (re.compile(r'^Draw (\d) cards? and gain (\d+) resources?\.$'), lambda found: ['카드 뽑기 ' + found.group(1), '자원 +' + found.group(2)]),
    (re.compile(r'^Add (\d) \[(bless|curse)\] tokens? to the chaos bag\.$'), lambda found: ['주머니 +' + found.group(2)] * int(found.group(1))),
    (re.compile(r'^Deal (\d) damage to (?:an?|1) (?:exhausted |non-\[\[Elite\]\] |ready )?enemy (?:not engaged with you )?at your location\.$'),
     lambda found: ['적 피해 ' + found.group(1)]),
    (re.compile(r'^Heal (\d) (damage|horror)\.$'), lambda found: [TAKE_WORDS[found.group(2)] + ' -' + found.group(1)]),
    (re.compile(r'^(?:You get|Get) \+(\d) (?:to your )?skill value for (?:that|this) test\.$'), lambda found: ['판정 보정 +' + found.group(1)]),
)


# 12-10 엑셀시어 2인 시험: 「Aloof. Patrol (nearest [[Crime Scene]] location).」처럼 괄호 붙은 키워드와 한 줄에 있으면 냉담을 못 읽었다 —
# 줄의 문장이 모두 키워드 꼴(낱말 · 낱말 숫자 · 「Patrol (…)」)이면 그 가운데 아는 키워드를 읽는다. 특성으로 정하는 출현은 「출현 특성: <영어 특성>」.
KEYWORD_SENTENCE = re.compile(r'^(?:[A-Z][a-z]+(?: \d)?|Patrol \([^)]*\))$')
SPAWN_TRAIT_LINE = re.compile(r'^<b>Spawn</b> - Nearest \[\[([A-Za-z\' -]+)\]\] location\.$')


# 12-23 탑의 적(09715 「Massive. Cannot make …」)이 거대로 안 읽히던 것: 줄 전체가 키워드여야만 읽어 「Hunter. Prey (…). Retaliate.」 · 「Aloof. Cannot be damaged.」 같은
# 적 27장이 사냥꾼 · 냉담 · 거대를 잃었다 — 줄 앞에서부터 키워드 꼴인 데까지 읽는다. 「(Night) Retaliate」처럼 때가 붙은 키워드는 늘 있는 것이 아니라 건너뛴다.
LEADING_KEYWORD = re.compile(r'^[A-Z][a-z]+(?: (?:\d|X))?(?: \[per_investigator\])?(?: \(.*\))?$')


def keyword_words(line):
    parts = [part.rstrip('.') for part in re.split(r'(?<=\.)\s+', line.strip()) if part]
    out = []
    for part in parts:
        plain = re.sub(r'</?[bi]>', '', part)
        if plain.startswith(('(Night', '(Day', 'Prey –', 'Prey -')):
            continue
        if not (KEYWORD_SENTENCE.match(plain) or LEADING_KEYWORD.match(plain)):
            break
        if plain in KEYWORDS:
            out.append('키워드: ' + KEYWORDS[plain])
    return out


# 12-17 01:08 망령 「적의 출현 키워드랑 폭로 키워드는 하나도 반영을 안 한 듯? … 적들 전체적으로 검토」: 고르는 출현(빈 장소 · 그 특성의 장소 · 가장 먼 곳 · 이어진 곳 ·
# 단서 가장 많은 곳 — 후보가 하나면 탁자가 놓고 여럿이면 판 위 띠에서 고른다)과 들어올 때 얹는 파멸. 가장 뒤쪽 · 먹잇감과 교전 · 가장 먼 빈 장소처럼 기준이 갈리는 것은 안 읽는다.
SPAWN_PICKS = (
    (re.compile(r'^<b>Spawn</b> - Any (?:empty location|location \(empty, if able\))\.$'), lambda found: '빈 장소'),
    (re.compile(r'^<b>Spawn</b> - Any empty \[\[([A-Za-z\' -]+)\]\] location\.$'), lambda found: '빈 특성 ' + found.group(1)),
    (re.compile(r'^<b>Spawn</b> - Any \[\[([A-Za-z\' -]+)\]\] location\.$'), lambda found: '특성 ' + found.group(1)),
    (re.compile(r'^<b>Spawn</b> - (?:Location farthest from you|Farthest location from you)\.$'), lambda found: '가장 먼 장소'),
    (re.compile(r'^<b>Spawn</b> - Location farthest from all investigators\.$'), lambda found: '모두에게서 가장 먼 장소'),
    (re.compile(r'^<b>Spawn</b> - (?:Any location connected to yours|Connecting location|Any connecting location)\.$'), lambda found: '이어진 장소'),
    (re.compile(r'^<b>Spawn</b> - (?:Location with the most clues|The location with the most clues)\.$'), lambda found: '단서 가장 많은 장소'),
)
ENEMY_PUT = (
    (re.compile(r'^<b>Revelation</b> - Put THIS into play at (?:the )?(.+?), with (\d) \[per_investigator\] clues on (?:him|her)\.$'),
     lambda found: ['출현: ' + found.group(1), '출현 단서: {} 인원'.format(found.group(2))]),
    (re.compile(r'^<b>Revelation</b> - Put THIS into play at a connecting location\.$'), lambda found: ['출현 고르기: 이어진 장소']),
    (re.compile(r'^<b>Revelation</b> - After THIS spawns, place either 1 or 2 doom on it\.$'), lambda found: ['출현 파멸: 1 또는 2']),
    (re.compile(r'^<b>Revelation</b> - Secretly add THIS to your hand\.'), lambda found: ['폭로: 손에 넣기']),
)
SPAWN_DOOM = (
    re.compile(r'^<b>Forced</b> - After THIS enters play: Place (\d) doom (?:on (?:it|him|her)|and 1 random set-aside key on it)\.$'),
    re.compile(r'^THIS enters play with (\d) doom on it\.$'),
)
ENEMY_FORCED = (
    (re.compile(r'^<b>Forced</b> - (?:At the end of the mythos phase|When the mythos phase ends): Place (\d) doom on THIS\.$'),
     lambda found: '강제 신화 끝: 이 적에 파멸 +' + found.group(1)),
    (re.compile(r'^<b>Forced</b> - At the end of the round, if THIS is ready and there is no doom on it: Place (\d) doom on it\.$'),
     lambda found: '강제 라운드 끝: 이 적에 파멸 +' + found.group(1) + ' (준비됐고 파멸이 없으면)'),
)


def enemy_spawn_lines(card, text):
    if card.get('type_code') != 'enemy':
        return []
    out = []
    if '<b>Spawn</b> - Engaged with Prey.' in text and '<b>Prey</b> - Most clues.' in text:
        out.append('출현 고르기: 단서 가장 많은 조사자')
    for line in own_name(card, text).replace('this enemy', 'THIS').split('\n'):
        for pattern, word in SPAWN_PICKS:
            found = pattern.match(line)
            if found:
                out.append('출현 고르기: ' + word(found))
        doom = next((found for found in (pattern.match(line) for pattern in SPAWN_DOOM) if found), None)
        if doom:
            out.append('출현 파멸: ' + doom.group(1))
        for pattern, made in ENEMY_FORCED:
            found = pattern.match(line)
            if found:
                out.append(made(found))
        for pattern, made in ENEMY_PUT:
            found = pattern.match(line)
            if found:
                out += made(found)
    return out


# 12-17 01:27 망령 「(스포일러)는 조사자당 +2 체력을 얻습니다. 처럼 조사자마다 스케일링 되는 것들」: 적의 글 「THIS gets +N [per_investigator] health」(70장쯤 —
# 자료의 health 칸에 조사자마다 표시가 없는 것)와 주요사건의 「This agenda gets +N [per_investigator] doom threshold」(7장).
PER_HEALTH = re.compile(r'^THIS gets \+(\d+) (?:\[per_investigator\] health|health per investigator)\b')
PER_DOOM = re.compile(r'^\*?This agenda gets \+(\d+) \[per_investigator\] doom threshold\.$')


def per_investigator_lines(card, text):
    out = []
    for part in re.split(r'(?<=\.)\s+|\n', own_name(card, text)):
        health = card.get('type_code') == 'enemy' and PER_HEALTH.match(part)
        doom = card.get('type_code') == 'agenda' and PER_DOOM.match(part)
        if health:
            out.append('체력 조사자마다: +' + health.group(1))
        if doom:
            out.append('파멸 한도 조사자마다: +' + doom.group(1))
    return out


# 12-17 01:35 망령 「은폐랑 무리떼 자동화는?」 · 「몹 키워드 자동화는 전체적으로 검토해」: 무리 n(14장 — X 2장은 손으로) · 은폐 n(조사자마다도 15장) · 순찰(장소 이름 ·
# 단서 있는 가장 가까운 곳 · 가장 가까운 빈 곳 — 그 밖의 기준은 「손으로」로 적고 탁자가 적 단계에 알린다). 끈질김 · 달아남은 위 KEYWORDS.
SWARM = re.compile(r'(?:^|\. |\n)Swarming (\d)( \[per_investigator\])?(?!\w)')
CONCEAL = re.compile(r'(?:^|\. |\n)Concealed (\d)( \[per_investigator\])?(?!\w)')
PATROL = re.compile(r'(?:^|\. |\n)Patrol \(([^)]*?)\s*\)')
PATROL_WORDS = {'nearest location with clues': '단서 있는 곳', 'nearest empty location': '빈 장소'}


def mob_keyword_lines(card, text):
    if card.get('type_code') != 'enemy':
        return []
    out = []
    swarm = SWARM.search(text)
    if swarm:
        out.append('무리: ' + swarm.group(1) + (' 인원' if swarm.group(2) else ''))
    conceal = CONCEAL.search(text)
    if conceal:
        out.append('은폐: ' + conceal.group(1) + (' 인원' if conceal.group(2) else ''))
    patrol = PATROL.search(text)
    if patrol:
        goal = patrol.group(1).strip()
        named = re.match(r'^(?:the )?([A-Z][^\[\]’\']*)$', goal) and not goal.startswith(('Nearest', 'Mother'))
        out.append('순찰: ' + (PATROL_WORDS.get(goal) or ('장소 ' + goal if named and goal not in ('clockwise', 'counterclockwise') else '손으로')))
    return out


def spawn_by_hand(card, text, made):
    """출현 글이 있는데 읽은 출현 줄이 없는 적 — 「출현 고르기: 손으로」(판의 장소 가운데 사람이 고른다). 뽑은 자리에 두고 교전하지 않게."""
    spawns = card.get('type_code') == 'enemy' and '<b>Spawn</b> -' in text
    read = any(line.startswith(('출현: ', '출현 특성: ', '출현 고르기: ')) for line in made)
    return ['출현 고르기: 손으로'] if spawns and not read else []


def keyword_lines(card, text):
    if card.get('type_code') not in ('enemy', 'treachery'):
        return []
    out = []
    for line in text.split('\n'):
        out += keyword_words(line)
        found = SPAWN_LINE.match(line)
        if found and card.get('type_code') == 'enemy' and not SPAWN_SKIP.match(found.group(1)):
            out.append('출현: ' + found.group(1))
        trait = SPAWN_TRAIT_LINE.match(line)
        if trait and card.get('type_code') == 'enemy':
            out.append('출현 특성: ' + trait.group(1))
    return out


def whole_text_line(card, text, kind, head, table):
    """카드 글 전체가 표의 문장으로만 되어 있을 때 한 줄로. 괄호 안의 조건(「(+2 damage instead if …)」)은 떼고 기본 값만 읽는다 — 뗐으면 둘째 값이 참."""
    if card.get('type_code') != kind or card.get('subtype_code'):
        return [], False
    plain = PARENS.sub('', text)
    parts = read_sentences([part for line in plain.split('\n') for part in sentences(line)], table)
    return ([head + '; '.join(parts)], plain != text) if parts else ([], False)


# 12-21 망령 「자동화 더 할 수 있는거 하고」: 글 전체는 못 읽는 사건도 앞에서부터 읽히는 문장까지 「내면:」으로 하고 나머지는 알림(자산 단추와 같은 약속).
# 읽힌 일이 하나도 없거나, 손으로 적은 줄이 있거나, 판정을 여는 사건(행동 줄의 몫)이면 만들지 않는다.
def event_partial_lines(card, text):
    if card.get('type_code') != 'event' or card.get('subtype_code') or manual_card_lines(card['code']) or re.search(r'<b>(?:Fight|Investigate|Evade)', text):
        return []
    steps, tell = [], bool(re.search(r'\([^)]*\binstead\b', text))
    for sentence in [part for line in PARENS.sub('', own_name(card, text)).split('\n') for part in sentences(line)]:
        made = read_sentences([sentence], PLAY_SENTENCES)
        made = made if made is not None else player_does(re.sub(r'^Then,? ', '', sentence))
        if made is None:
            tell = True
            break
        steps += made
    if not [step for step in steps if not step.startswith(('필요 ', '행동 -'))]:
        return []
    if not tell:
        return ['내면: ' + '; '.join(steps)]
    return ['내면: ' + '; '.join(steps + ['알림 「%s」의 나머지 글은 카드대로 해 주세요' % (card.get('name') or '')])]


TALENT_LINE = re.compile(
    r'^\[fast\] Spend (\d) resources?: You get \+(\d) \[(willpower|intellect|combat|agility)\] for this skill test'
    r'(?: \(\+(\d) \[\w+\] instead if this is an? (investigation|attack|evasion)(?: or (?:an? )?(investigation|attack|evasion|parley))?\))?\.$'
)
TALENT_KINDS = {'investigation': '조사', 'attack': '전투', 'evasion': '회피'}


def talent_lines(card, text):
    """재능 자산의 「[fast] 자원 N: 이 판정에 +M」 → 판정 띠에 뜨는 단추."""
    if card.get('type_code') != 'asset':
        return []
    out = []
    for line in text.split('\n'):
        found = TALENT_LINE.match(line)
        if found:
            cost, plus, skill = found.group(1), found.group(2), SKILL_WORDS[found.group(3)]
            out.append('단추 %s +%s (자원 %s): 필요 판정 %s; 필요 자원 %s; 자원 -%s; 판정 보정 +%s' % (skill, plus, cost, skill, cost, cost, plus))
            if found.group(4):
                kinds = [TALENT_KINDS[kind] for kind in (found.group(5), found.group(6)) if kind in TALENT_KINDS]
                out.append(
                    '단추 %s +%s (자원 %s · %s 중): 필요 판정 %s %s; 필요 자원 %s; 자원 -%s; 판정 보정 +%s'
                    % (skill, found.group(4), cost, ' · '.join(kinds), skill, '|'.join(kinds), cost, cost, found.group(4))
                )
    return out


# 12-10 00:35 망령 「응 계속 해」: 대상을 고르는 자산 능력 — 「[action|fast] <비용>: Deal N damage to an enemy at your location.」 · 「… Heal N … from an investigator at your location.」
TARGET_LINE = re.compile(r'^\[(action|fast)\](?: (Spend 1 \w+|Exhaust [^:,]+|Discard [^:,]+))?: (.+)$')
TARGET_EFFECTS = (
    (re.compile(r'^Deal (\d) damage to an enemy at your location\.(?: This action does not provoke attacks of opportunity\.)?$'),
     lambda found: ('적에게 피해 ' + found.group(1), '적 피해 ' + found.group(1))),
    (re.compile(r'^Heal (\d) (damage|horror) from an investigator at your location\.$'),
     lambda found: (TAKE_WORDS[found.group(2)] + ' ' + found.group(1) + ' 치유', '치유 ' + TAKE_WORDS[found.group(2)] + ' ' + found.group(1))),
    (re.compile(r'^Heal (\d) damage or horror from an investigator at your location\.$'),
     lambda found: ('피해나 공포 ' + found.group(1) + ' 치유', '치유 피해|공포 ' + found.group(1))),
)


def target_lines(card, text):
    if card.get('type_code') != 'asset':
        return [], False
    out, loose = [], False
    for line in text.split('\n'):
        found = TARGET_LINE.match(line)
        if not found:
            continue
        plain = PARENS.sub('', found.group(3))
        made = next((build(hit) for pattern, build in TARGET_EFFECTS for hit in [pattern.match(plain)] if hit), None)
        cost, note = [], ''
        for pattern, build, name in COST_LINES:
            matched = pattern.match(found.group(2) or '')
            if matched:
                cost, note = build(matched), name(matched)
        if not made or (found.group(2) and not cost):
            continue
        action = ['행동 -1'] if found.group(1) == 'action' else []
        label = made[0] + (' (' + COST_NAMES.get(note, note) + ')' if note else '')
        out.append('단추 ' + label + ': ' + '; '.join(cost + action + [made[1]]))
        loose = loose or plain != found.group(3)
    return out, loose


# 12-10 00:35 망령 「응 계속 해」: 전투 · 회피 · 조사를 하는 사건 — 「<b>Fight.</b> …」. 판정을 여는 데 필요한 문장(능력 · 보정 · 추가 피해)만 읽고,
# 판정 뒤의 일(「If you succeed, …」 · 「Then, …」)은 읽지 않고 참고 줄을 단다. 그 밖에 모르는 문장이 있으면 만들지 않는다.
EVENT_TEST = re.compile(r'^<b>(Fight|Investigate|Evade)\.</b> ?(.*)$')
EVENT_ADD = re.compile(r'^Add your \[(\w+)\](?: value)? to your skill value for this (?:attack|evasion attempt|investigation)\.$')
EVENT_LATER = re.compile(r'^(If |Then, |After |This action does not provoke)')
EVENT_PLAIN = re.compile(r'^(Fast\.|Play only during your turn\.|Myriad\.)$')
BONUS_NOTE = '참고: 조건이 붙은 보정 · 덤 피해는 조건이 맞으면 판정 띠에서 고쳐 주세요'
EVENT_NOTE = '참고: 판정을 연 뒤의 효과(성공하면 … · 그런 다음 …)는 카드를 보고 손으로 해 주세요'


# 12-16 23:34 팀원 제보(망령 님이 옮김) 「탐구자 이벤트 '야근'이 내면 행동만 먹고 자원도 안 주고 조사를 시켜주지도 않아서」:
# 못 읽는 문장이 하나라도 있으면 줄을 안 만들던 것을 — 판정을 여는 사건은 읽힌 조각만으로 줄을 만들고 나머지는 참고 줄(손으로).
# 판정 없이 되는 것(Automatically …) · 난이도를 바꾸는 것(The difficulty of this skill test …)은 판정을 열면 틀리니 만들지 않는다.
EVENT_NO_TEST = re.compile(r'^<b>Evade\.</b> Automatically evade', re.M)
# 12-16 23:51: 판정 없이 회피하는 사건(교활한 움직임 · 유인) → 「내면: 회피 자동 모두|1」(state.js effectAutoEvade)
AUTO_EVADE = re.compile(r'^<b>Evade\.</b> Automatically evade (all enemies|a non-\[\[Elite\]\] enemy) at your location\.$', re.M)
# 「고르기」 사건(조명탄 · 미끼 던지기)의 판정 선택지 — 선택지마다 「행동 <판정> (선택지 n)」
EITHER_HEAD = re.compile(r'^Either \(choose one\):$')
EITHER_OPTION = re.compile(r'^- <b>(Fight|Investigate|Evade)\.</b> ?(.*)$')
# 「<b>Engage.</b> <b>Fight.</b>」처럼 앞에 다른 굵은 행동이 붙은 사건
EVENT_LEAD = re.compile(r'^(?:<b>(?:Engage|Move|Parley)\.</b> )+(?=<b>(?:Fight|Investigate|Evade)\.</b>)')


def auto_evade_lines(card, text):
    if card.get('type_code') != 'event':
        return []
    found = AUTO_EVADE.search(text)
    if not found:
        return []
    others = [line for line in text.split('\n') if line and not AUTO_EVADE.match(line)]
    return ['내면: 회피 자동 ' + ('모두' if found.group(1).startswith('all') else '1')] + ([EVENT_NOTE] if others else [])


def either_test_lines(card, text):
    lines = [line for line in text.split('\n') if line]
    if card.get('type_code') != 'event' or not any(EITHER_HEAD.match(line) for line in lines):
        return []
    out = []
    for line in lines:
        found = EITHER_OPTION.match(line)
        if found:
            parts, _ = read_each([part for part in sentences(PARENS.sub('', found.group(2))) if not EVENT_LATER.match(part)], ACT_SENTENCES)
            test = TEST_WORDS[found.group(1)]
            out.append('행동 ' + test + ' (선택지 ' + str(len(out) + 1) + '): ' + '; '.join([test] + parts))
    return out + [EVENT_NOTE] if out else []


def read_each(parts, table):
    """문장마다 표로 읽는다 — (읽힌 조각들, 못 읽은 문장 수)."""
    out, missed = [], 0
    for part in parts:
        made = read_sentences([part], table)
        if made is None:
            missed += 1
        else:
            out += made
    return out, missed


def event_test_lines(card, text):
    if card.get('type_code') != 'event' or card.get('subtype_code') or EVENT_NO_TEST.search(text):
        return []
    lines = [EVENT_LEAD.sub('', line) for line in text.split('\n') if line]
    tests = [EVENT_TEST.match(line) for line in lines]
    if sum(1 for found in tests if found) != 1:
        return either_test_lines(card, text)
    others = any(not found and not EVENT_PLAIN.match(line) for line, found in zip(lines, tests))
    found = next(item for item in tests if item)
    every = sentences(PARENS.sub('', found.group(2)))
    adds = [EVENT_ADD.match(part) for part in every]
    firm = [part for part, add in zip(every, adds) if not add and not EVENT_LATER.match(part)]
    parts, missed = read_each(firm, ACT_SENTENCES)
    test = TEST_WORDS[found.group(1)]
    added = ['능력 더하기 ' + SKILL_WORDS[add.group(1)] for add in adds if add]
    loose = missed or others or len(firm) + len(added) < len(every) or '(' in found.group(2)
    return ['행동 ' + test + ': ' + '; '.join([test] + added + parts)] + ([EVENT_NOTE] if loose else [])


# 12-10 00:58 망령 「반응 능력을 단추로 만들기 · 덱 검색 창」: 자산의 반응 능력 가운데 하는 일이 「자원 N」 · 「카드 N장」뿐인 것과, 덱에서 찾아 뽑는 능력.
# 언제 터지는지는 탁자가 모르므로 저절로 하지 않고 단추로만 낸다(조건은 카드 글을 보고 사람이 누른다). 비용이 더 붙은 것(「…, add 1 curse token」)은 읽지 않는다.
REACTION_LINE = re.compile(r'^\[reaction\] (.+?): (Gain (\d) resources?\.|Draw (\d) cards?\.)$')
REACTION_EXHAUST = re.compile(r', exhaust (?:this )?[^,]+$')
REACTION_COST = re.compile(r', (?:add|spend|discard|reveal|take|place|remove) ')
SEARCH_LINE = re.compile(
    r'^\[(fast|action|reaction)\] ?(.*?): Search (?:the top (\d+) cards of )?your deck for .+? and (?:draw it|add it to your hand)\. Shuffle your deck\.$'
)


# 12-10 01:40 망령 「692 노트 읽고 계속」(반응 단추를 더 맞는 자리에만): 반응이 언제 터지는지를 확실히 읽을 수 있는 것만 「때 …」로 적는다.
# 탁자는 그 줄을 보고 판정 띠에 단추를 띄울지 정한다(조사 성공 뒤 · 적 쓰러뜨린 뒤 …). 못 읽는 것은 「때」 없이 카드 위 단추로만 둔다.
REACTION_WHEN = (
    (re.compile(r'^After you successfully investigate$'), '조사 성공'),
    (re.compile(r'^After you successfully investigate by exactly 1 or 3$'), '조사 성공 차이 1|3'),
    (re.compile(r'^After you (?:successfully )?evade an enemy$'), '회피 성공'),
    (re.compile(r'^After you fail a skill test$'), '판정 실패'),
    (re.compile(r'^After you succeed at a skill test by (\d) or more$'), '판정 성공 차이 {0}+'),
    (re.compile(r'^After you defeat an enemy$'), '적 쓰러뜨림'),
    (re.compile(r'^After you commit exactly 1 card to a skill test$'), '카드 1장 올림'),
)


def reaction_when(trigger):
    for pattern, tag in REACTION_WHEN:
        found = pattern.match(trigger)
        if found:
            return ['때 ' + tag.format(*found.groups())]
    return []


def reaction_lines(card, text):
    if card.get('type_code') != 'asset':
        return []
    out = []
    for line in text.split('\n'):
        found = REACTION_LINE.match(line)
        if not found:
            continue
        trigger = found.group(1)
        exhaust = bool(REACTION_EXHAUST.search(trigger))
        if REACTION_COST.search(REACTION_EXHAUST.sub('', trigger)):
            continue
        gain = '자원 +' + found.group(3) if found.group(3) else '카드 뽑기 ' + found.group(4)
        name = '자원 ' + found.group(3) if found.group(3) else '카드 ' + found.group(4) + '장'
        when = reaction_when(REACTION_EXHAUST.sub('', trigger))
        cost = ['필요 준비됨', '소진'] if exhaust else []
        out.append('단추 반응 — ' + name + (' (소진)' if exhaust else '') + ': ' + '; '.join(when + cost + [gain]))
    return out


# 12-16 23:42 망령 「혹시 조사자 능력 정도는 자동화 되나요?」: 조사자 카드의 반응 · [fast] 능력 가운데 하는 일이 꼴이 정해진 것(단서 · 자원 · 카드 · 적 피해 1 · 축복 · 추가 행동)만
# 매트의 조사자 단추로. 언제 터지는지는 사람이 본다(「때 …」를 읽은 것만 판정 띠에도). 「라운드 · 차례당 1회」는 라운드 1회 단추, 단계 · 판정 · 게임당은 이름에만 적는다.
# 「추가 행동(…에만)」은 누르는 추가 행동 단추(라운드 1회 — 무엇에 쓰는지는 카드대로).
INV_ABILITY = re.compile(r'^\[(reaction|fast)\] ?(.*?): (.+?)(?: \(Limit once per (round|phase|turn|test|game)[^)]*\))?$')
INV_DOES = (
    (re.compile(r'^Discover (\d) clues? at your location\.$'), lambda found: (['단서 발견 ' + found.group(1)], '단서 ' + found.group(1))),
    (re.compile(r'^Gain (\d) resources?\.$'), lambda found: (['자원 +' + found.group(1)], '자원 ' + found.group(1))),
    (re.compile(r'^Draw (\d) cards?\.$'), lambda found: (['카드 뽑기 ' + found.group(1)], '카드 ' + found.group(1) + '장')),
    (re.compile(r'^Draw 1 card and gain 1 resource\.$'), lambda found: (['카드 뽑기 1', '자원 +1'], '카드 1장 · 자원 1')),
    (re.compile(r'^Deal 1 damage to an enemy at your location\.$'), lambda found: (['적 피해 1'], '적 피해 1')),
    (re.compile(r'^Add 1 \[(bless|curse)\] token to the chaos bag\.$'), lambda found: (['주머니 +' + found.group(1)], '주머니 +' + found.group(1))),
    (re.compile(r'^You may take an additional action this turn\.$'), lambda found: (['행동 +1'], '추가 행동')),
)
INV_FAST_COST = re.compile(r'^During your turn, spend (\d) resources$')
INV_LIMIT_WORDS = {'phase': '단계', 'test': '판정', 'game': '게임'}
INV_EXTRA_ACTION = re.compile(r'^(?:While .+?, )?You may take an additional action during your turn, which (?:can|may) only be used .+\.$')


def investigator_lines(card, text):
    if card.get('type_code') != 'investigator':
        return []
    out = []
    for line in text.split('\n'):
        if INV_EXTRA_ACTION.match(line):
            out.append('단추 추가 행동 — 카드 글의 그 일에만 (라운드 1회): 행동 +1')
            continue
        found = INV_ABILITY.match(line)
        if not found:
            continue
        kind, trigger, does, limit = found.groups()
        made = next((build(hit) for pattern, build in INV_DOES for hit in [pattern.match(does)] if hit), None)
        if not made:
            continue
        effects, name = made
        if kind == 'fast':
            cost = INV_FAST_COST.match(trigger)
            if trigger and not cost:
                continue
            effects = (['필요 자원 ' + cost.group(1), '자원 -' + cost.group(1)] if cost else []) + effects
            label = name + (' (자원 ' + cost.group(1) + ')' if cost else '')
        else:
            if REACTION_COST.search(', ' + trigger.split(', ', 1)[1]) if ', ' in trigger else False:
                continue
            effects = reaction_when(trigger) + effects
            label = '반응 — ' + name
        label += ' · ' + INV_LIMIT_WORDS[limit] + ' 1회' if limit in INV_LIMIT_WORDS else ''
        out.append('단추 ' + label + (' (라운드 1회)' if limit in ('round', 'turn') else '') + ': ' + '; '.join(effects))
    return out


# 12-19 20:00 망령 「엘더 사인 효과도 공식 조사자들 거 자동화 + 커스텀 조사자들도 추천기 시도 해보고」: 조사자의 「[elder_sign] effect: …」 →
# 보정(「+N.」 — SCED 자료에 없는 판만) · 「~마다 +1」 셈 · 자동 성공 · 뽑자마자 하는 일 · 성공하면 하는 일 · 「~해도 된다」(단추 「때 토큰 elder_sign」 — 판정 띠).
# 문장마다 따로 읽고, 못 읽은 문장은 건너뛴다(판정 띠의 고대 표식 글은 늘 보인다). 같은 꼴을 js/auto.js SUGGEST_ELDER 가 한국어 글에서 읽는다(커스텀 조사자 추천).
ELDER_LINE = re.compile(r'^\[elder_sign\] effect: (.+)$')
ELDER_EACH = (
    (re.compile(r'^\+(\d) for each clue on your location\.?$'), lambda found: '내 장소 단서'),
    (re.compile(r'^\+(\d) for each horror on (?:THIS|[A-Z][\w. ]+)\.?$'), lambda found: '공포'),
    (re.compile(r'^\+(\d) for each damage on (?:THIS|[A-Z][\w. ]+)\.?$'), lambda found: '피해'),
    (re.compile(r'^\+(\d) for each resource you have\.?$'), lambda found: '자원'),
    (re.compile(r'^\+(\d) for each exhausted enemy in play\.?$'), lambda found: '소진된 적'),
    (re.compile(r'^\+(\d) for each enemy at your location\.?$'), lambda found: '내 장소 적'),
    (re.compile(r'^\+(\d) for each \[\[(\w+)\]\] asset you control\.?$'), lambda found: '특성 자산 ' + found.group(2)),
    (re.compile(r'^\+(\d) for each \[(bless|curse)\] token in the chaos bag\.?$'), lambda found: '주머니 ' + found.group(2)),
    (re.compile(r'^\+(\d) for each \[(bless|curse)\] token revealed during this test\.?$'), lambda found: '판정 토큰 ' + found.group(2)),
)
ELDER_DOES = (
    (re.compile(r'^[Dd]raw (\d) cards?$'), lambda found: ['카드 뽑기 ' + found.group(1)]),
    (re.compile(r'^[Gg]ain (\d) resources?$'), lambda found: ['자원 +' + found.group(1)]),
    (re.compile(r'^[Dd]raw 1 card and gain 1 resource$'), lambda found: ['카드 뽑기 1', '자원 +1']),
    (re.compile(r'^[Hh]eal 1 (damage|horror)$'), lambda found: [('피해' if found.group(1) == 'damage' else '공포') + ' -1']),
    (re.compile(r'^[Aa]dd 1 \[(bless|curse)\] token to the chaos bag$'), lambda found: ['주머니 +' + found.group(1)]),
    (re.compile(r'^[Aa]dd 1 \[bless\] and 1 \[curse\] token to the chaos bag$'), lambda found: ['주머니 +bless', '주머니 +curse']),
)
ELDER_SUCCESS = re.compile(r'^If (?:you succeed|this (?:skill )?test is successful), (.+)$')
ELDER_WIN = (
    (re.compile(r'^You automatically succeed$'), lambda card, found: ''),
    (re.compile(r'^If (.+?) is in play, you automatically succeed instead$'), lambda card, found: '플레이 중 ' + (player_code_of(found.group(1)) or '')),
    (re.compile(r'^If there is an exhausted enemy at your location, you automatically succeed instead$'), lambda card, found: '내 장소 소진된 적'),
)
# 고를 것이 있거나 「~해도 된다」인 일 → 단추(판정 띠 — 고대 표식을 뽑은 판정에서만): (꼴, 단추 이름, 일).
ELDER_BUTTONS = (
    (re.compile(r'^You may heal 1 (damage|horror)$'), lambda found: (('피해' if found.group(1) == 'damage' else '공포') + ' 1 회복', [('피해' if found.group(1) == 'damage' else '공포') + ' -1'])),
    (re.compile(r'^(?:You may )?[Hh]eal 1 (damage|horror) from an investigator( or \[\[Ally\]\] asset)? at your location$'),
     lambda found: ('같은 장소 조사자' + (' · 조력자' if found.group(2) else '') + ' ' + ('피해' if found.group(1) == 'damage' else '공포') + ' 1 회복',
                    [('골라 치유 ' if found.group(2) else '치유 ') + ('피해' if found.group(1) == 'damage' else '공포') + ' 1'])),
    (re.compile(r'^Deal 1 damage to an enemy at your location$'), lambda found: ('적 피해 1', ['적 피해 1'])),
    (re.compile(r'^After this test ends, you may move to a connecting location$'), lambda found: ('이어진 장소로 이동', ['이어진 장소로 이동'])),
    (re.compile(r'^Search the top (\d) cards of your deck for an? (?:\[\[\w+\]\] asset|event|card)(?: and draw it)?$'), lambda found: ('덱 위 ' + found.group(1) + '장에서 찾기', ['덱 검색 ' + found.group(1)])),
)
ELDER_SKIP = re.compile(r'^Shuffle your deck$')
_player_names = {}


def player_code_of(name):
    """플레이어 카드의 영어 이름 → 번호(이름이 하나뿐일 때만 — 판이 여럿이면 가장 앞 번호)."""
    if not _player_names:
        data = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data')
        for card in load(os.path.join(data, 'player.json')):
            if not card.get('duplicate_of'):
                _player_names.setdefault((card.get('name_en') or card.get('name') or '').lower(), card['code'])
    return _player_names.get(name.lower().replace('’', "'"))


def elder_sentence(card, sentence, out, buttons):
    sentence = sentence.strip().rstrip('.')
    if not sentence or ELDER_SKIP.match(sentence):
        return
    for pattern, build in ELDER_WIN:
        found = pattern.match(sentence)
        if found:
            cond = build(card, found)
            if cond != '플레이 중 ':
                out.append('고대 표식 자동 성공' + (': ' + cond if cond else ''))
            return
    success = ELDER_SUCCESS.match(sentence)
    body = success.group(1) if success else sentence
    does = next((build(found) for pattern, build in ELDER_DOES for found in [pattern.match(body)] if found), None)
    if does:
        out.append(('고대 표식 성공하면: ' if success else '고대 표식 공개: ') + '; '.join(does))
        return
    if success:
        return
    button = next((build(found) for pattern, build in ELDER_BUTTONS for found in [pattern.match(sentence)] if found), None)
    if button:
        buttons.append('단추 고대 표식 — ' + button[0] + ': 때 토큰 elder_sign; ' + '; '.join(button[1]))


def elder_lines(card, text):
    if card.get('type_code') != 'investigator':
        return []
    out, buttons = [], []
    for line in text.split('\n'):
        found = ELDER_LINE.match(line.strip())
        if not found:
            continue
        sentences = re.split(r'(?<=\.) (?=[A-Z])', found.group(1))
        first = sentences[0].strip()
        each = next(((hit, build) for pattern, build in ELDER_EACH for hit in [pattern.match(first)] if hit), None)
        fixed = re.match(r'^([+-]\d+)\.?$', first)
        if each:
            out.append('고대 표식: X = ' + each[1](each[0]) + ('' if each[0].group(1) == '1' else ' ×' + each[0].group(1)))
        elif fixed:
            out.append('고대 표식: ' + ('0' if int(fixed.group(1)) == 0 else '%+d' % int(fixed.group(1))))
        for sentence in sentences[1:] if (each or fixed) else sentences:
            elder_sentence(card, sentence, out, buttons)
    return out + buttons


ELDER_HEADS = ('고대 표식: ', '고대 표식 ', '단추 고대 표식 — ')
ELDER_FIXED = re.compile(r'^고대 표식: (X|[+-]?\d+)$')
ELDER_WHEN = '때 토큰 elder_sign'


ELDER_DOES_HEADS = ('단추 고대 표식 — ', '고대 표식 공개: ', '고대 표식 성공하면: ')


def elder_made(line):
    return line.startswith(('고대 표식: X = ', '고대 표식 자동', '고대 표식 공개: ', '고대 표식 성공하면: ')) or (line.startswith('단추 고대 표식 — ') and ELDER_WHEN in line)


def refresh_elder(kept, made, code):
    """12-19: 글에서 읽은 고대 표식 줄. 셈 · 자동 성공 · 공개 · 성공하면 · 단추는 새로 읽은 것으로 바꾸고, 손으로 적은 줄(auto_manual)은 남긴다
    (12-22 — 손으로 적은 고대 표식 일이 다시 만들 때마다 지워지던 것. 손 줄이 있으면 글에서 읽은 일은 얹지 않는다).
    보정(「고대 표식: +N」)은 SCED 자료에 없을 때만 얹는다. 바꾼 줄 수."""
    hand = [line for line in manual_card_lines(code) if elder_made(line) or line.startswith('단추 고대 표식 — ')]
    does = any(line.startswith(ELDER_DOES_HEADS) for line in hand)
    fresh = [line for line in hand if elder_made(line)] + [line for line in made if elder_made(line) and line not in hand and not (does and line.startswith(ELDER_DOES_HEADS))]
    if sorted(fresh) == sorted(line for line in kept if elder_made(line)):
        fresh = [line for line in kept if elder_made(line)]
    fixed = [] if any(ELDER_FIXED.match(line) for line in kept) else [line for line in made if ELDER_FIXED.match(line)]
    target = [line for line in kept if not elder_made(line)] + fixed + fresh
    if target == kept:
        return 0
    changed = len(set(target) ^ set(kept))
    kept[:] = target
    return changed


# 12-17 00:01 망령 「룬 새김 도끼 같이 '매 라운드 시작에, 이 카드에 충전을 1회 보충합니다.' 이거는 자동화 가능할까요?」:
# 「Replenish (1 of) these/this … at the start of each round.」 → 「강제 라운드 시작: 토큰 보충 1|모두」(state.js roundStartForced — 신화 단계에 들어설 때).
REPLENISH_ROUND = re.compile(r'Replenish (?:(\d) of )?(?:these|this) \w+ at the start of each round\.')


def replenish_lines(text):
    found = REPLENISH_ROUND.search(text)
    return ['강제 라운드 시작: 토큰 보충 ' + (found.group(1) or '모두')] if found else []


# 12-17 00:17 망령 「구울 사제를 쓰러뜨리는 게 주요 목적 진행 조건인데 단서 외의 주요 목적 진행도 검토」: 주요목적의 「목표 –」 문장 가운데 꼴이 정해진 것 → 「목표: …」
# (room/state.js checkObjective). 이름에 괄호(부제)가 붙은 장소는 같은 이름이 여럿이라 읽지 않는다 — 확실할 때만.
OBJECTIVE_LINE = re.compile(r'<b>Objective</b>\s*[–-]\s*([^\n]+)')
NAME = r'(?:the )?([A-Z][^,()<]*?)'
OBJECTIVE_GOALS = (
    (re.compile(r'If ' + NAME + r' is [Dd]efeated, advance\.'), lambda found: '쓰러뜨리면 ' + found.group(1)),
    (re.compile(r'(?:If|When) an investigator enters ' + NAME + r', (?:immediately )?advance\.'), lambda found: '들어오면 ' + found.group(1)),
    (re.compile(r'If there are no clues (?:remaining )?(?:in|on) ' + NAME + r', (?:immediately )?advance\.'), lambda found: '단서 없음 ' + found.group(1)),
    (re.compile(r'If each (?:undefeated |surviving )?investigator is at ' + NAME + r'(?: and there are no clues on (?:that location|it)|,? and no clues are on it)?, (?:immediately )?advance\.'),
     lambda found: '모두 그 장소 ' + found.group(1) + (' · 단서 없음' if 'clues' in found.group(0) else '')),
    (re.compile(r'If each undefeated investigator has resigned, advance\.'), lambda found: '모두 후퇴'),
    (re.compile(r'When the investigators have collected the requisite number of clues, they must immediately spend them and advance\.'), lambda found: '단서 모이면 바로'),
    (re.compile(r'Only investigators (?:at|in) ' + NAME + r' (?:may|can) spend the requisite number of clues, as a group, to advance\.'), lambda found: '단서 낼 곳 ' + found.group(1)),
)


def objective_lines(card, text):
    if card.get('type_code') != 'act':
        return []
    found = OBJECTIVE_LINE.search(text)
    if not found:
        return []
    for pattern, build in OBJECTIVE_GOALS:
        hit = pattern.search(found.group(1))
        if hit:
            return ['목표: ' + build(hit).strip()]
    return []


def search_lines(card, text):
    if card.get('type_code') != 'asset':
        return []
    out = []
    for line in text.split('\n'):
        found = SEARCH_LINE.match(line)
        if not found:
            continue
        kind, cost, count = found.group(1), found.group(2), found.group(3) or '모두'
        effects, note = [], ''
        if kind == 'reaction':
            exhaust = bool(REACTION_EXHAUST.search(cost))
            if REACTION_COST.search(REACTION_EXHAUST.sub('', cost)):
                continue
            effects, note = (['필요 준비됨', '소진'], '소진') if exhaust else ([], '')
        elif cost:
            for pattern, build, name in COST_LINES:
                matched = pattern.match(cost)
                if matched:
                    effects, note = build(matched), name(matched)
            if not effects:
                continue
        action = ['행동 -1'] if kind == 'action' else []
        label = '덱 ' + ('전체' if count == '모두' else '위 ' + count + '장') + '에서 찾기' + (' (' + COST_NAMES.get(note, note) + ')' if note else '')
        out.append('단추 ' + label + ': ' + '; '.join(effects + action + ['덱 검색 ' + count]))
    return out


# 12-13 망령 「남은 일 해」(다른 시나리오의 「넘기면:」 줄): 주요사건 · 주요목적 뒷면 가운데 조건 · 선택 · 기록지가 없는 것만, 꼴이 정해진 문장을 세팅 일로 읽는다.
# 앞에서부터 읽히는 문장까지만 일로 적고(못 읽은 문장 뒤의 일은 차례가 꼬이니 — 「구울이 나타날 때까지 버리고 → 버린 더미 섞기」), 못 읽은 문장이 남으면 「나머지는 손으로」 알림을 붙인다.
FLIP_SPAWN = re.compile(r'^Spawn the set-aside (.+?)(?: enemy)? (?:at|in) (?:the )?(.+?)\.$')
FLIP_SENTENCES = (
    (re.compile(r'^Shuffle the encounter discard pile into the encounter deck\.$'), '조우 덱 버린 더미와 섞기'),
    (re.compile(r'^(?:Each investigator loses (?:all|each) of (?:their|his or her) clues|Discard all clues controlled by the investigators)\.$'), '조사자 단서 비우기'),
)
# 12-17 01:11 망령 「주요 사건 뒷면에 무언가 효과나 변환있는 것들 전체적 검토」: 뒷면이 「(→R1)」뿐인 카드 — 그 결말을 적어 둔다(끝내기 창이 미리 고른다).
FLIP_GO = re.compile(r'^\(→R(\d+)\)\.?$')
FLIP_LEFT = '알림: 「{}」 뒷면의 나머지 일은 카드 뒷면을 보고 손으로 해 주세요.'
_pack_names = {}


def pack_names(pack):
    """그 묶음(pack)의 (종류, 영어 이름) → 번호. 같은 이름이 둘이면 쓰지 않는다(None)."""
    if not _pack_names:
        data = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data')
        for card in load(os.path.join(data, 'encounter.json')):
            key = (card.get('type_code'), (card.get('name_en') or card.get('name') or '').lower())
            names = _pack_names.setdefault(card.get('pack_code'), {})
            names[key] = None if key in names and names[key] != card['code'] else card['code']
    return _pack_names.get(pack, {})


def flip_spawn(card, found):
    names = pack_names(card.get('pack_code'))
    enemy = names.get(('enemy', found.group(1).lower()))
    place = names.get(('location', found.group(2).lower())) or names.get(('location', 'the ' + found.group(2).lower()))
    return '시작 적: {} 1 @ {}'.format(enemy, place) if enemy and place else None


# 12-17 01:22 망령 「뒷면으로 들어온 카드에 적힌 나머지 일 — 자동화 여지 없나?」: 뒷면이 적 · 장소 · 자산인 주요사건 · 목적(탁자의 enterBack 이 그 카드를 들인다)의
# 뒷면 카드 폭로 글 가운데 첫 문장(「… 를 판에 놓는다」) 뒤의 일 — 따로 둔 적 출현 · 게임에서 빼기 · 따로 둔 카드 붙이기 · 모두 그 장소로. 못 읽은 문장부터는 알림.
BACK_PUT = re.compile(r'^Put .+? into play\b(.*)\.$')
BACK_MOVE_ALL = re.compile(r'^ and move each investigator to it$')
BACK_LEAD_SPAWN = re.compile(r'^The lead investigator spawns the set-aside (.+?) (?:at|in) (?:the )?(.+?)\.$')
BACK_REMOVE = re.compile(r'^Remove (?:the )?(.+?) from the game\.$')
BACK_ATTACH = re.compile(r'^Attach the set-aside (.+?) to (?:the )?(.+?)\.$')


_encounter_cards = {}


def encounter_card(code):
    if not _encounter_cards:
        data = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data')
        _encounter_cards.update((card['code'], card) for card in load(os.path.join(data, 'encounter.json')))
    return _encounter_cards.get(code)


def unique_code(names, kinds, clean):
    return next((names.get(key) for kind in kinds for key in ((kind, clean), (kind, 'the ' + clean)) if names.get(key)), None)


def pack_code_of(card, kinds, name):
    """그 묶음에서 이름으로 카드 번호 — 없으면 모든 묶음에서 이름이 하나뿐인 카드(다른 묶음의 따로 둔 카드 — 알레한드로 벨라 · 창백한 가면을 쓴 남자)."""
    clean = re.sub(r'\s*<i>.*?</i>', '', name).strip().lower()
    found = unique_code(pack_names(card.get('pack_code')), kinds, clean)
    if found:
        return found
    everywhere = {}
    for names in _pack_names.values():
        for key, code in names.items():
            everywhere[key] = None if key in everywhere and everywhere[key] != code else code
    return unique_code(everywhere, kinds, clean)


def back_part(card, part):
    spawn = FLIP_SPAWN.match(part) or BACK_LEAD_SPAWN.match(part)
    if spawn:
        enemy = pack_code_of(card, ('enemy',), spawn.group(1))
        place = pack_code_of(card, ('location',), spawn.group(2))
        return '시작 적: {} 1 @ {}'.format(enemy, place) if enemy and place else None
    removed = BACK_REMOVE.match(part)
    if removed:
        code = pack_code_of(card, ('enemy', 'asset'), removed.group(1))
        return code and '게임에서 빼기 ' + code
    attach = BACK_ATTACH.match(part)
    if attach:
        what = pack_code_of(card, ('asset', 'story', 'treachery'), attach.group(1))
        place = pack_code_of(card, ('location',), attach.group(2))
        return what and place and '카드 놓기 {} @ {}'.format(what, place)
    return next((does for pattern, does in FLIP_SENTENCES if pattern.match(part)), None)


def back_card_lines(card, back):
    found = re.search(r'<b>Revelation</b> - ([^\n]+)', back.get('text_en') or back.get('text') or '')
    if not found or 'Switch this card' in found.group(1):
        return []
    parts = sentences(FLIP_TAGS.sub('', found.group(1)).replace(' (The Tattered King)', ''))
    put = parts and BACK_PUT.match(parts[0])
    if not put:
        return []
    done = ['조사자 이동 ' + back['code']] if BACK_MOVE_ALL.match(put.group(1)) else []
    left = bool(put.group(1)) and not done and not put.group(1).startswith((' in ', ' at ', ', under'))
    for part in parts[1:]:
        made = back_part(card, part)
        if not made:
            left = True
            break
        done.append(made)
    return ['넘기면: ' + line for line in done + ([FLIP_LEFT.format(card.get('name') or card['code'])] if left else [])]


# 12-17 06:53 망령 「다른 시나리오들 전부 다 검토해」(지하 세계의 포식자 제보 뒤): 뒷면 글 688장 가운데 540장에 넘기면 줄이 하나도 없었다 —
# 글 전체에 조건 · 고르기가 하나라도 있으면 건너뛰던 것(FLIP_SKIP)을, 앞에서부터 읽히는 문장까지 읽고 못 읽은 문장(조건 · 고르기 포함)에서 멈추게 바꿨다.
# 나머지는 알림 + 넘길 때 모두에게 뜨는 뒷면 창으로 손으로. 문장 읽기는 표 FLIP_READERS 하나(이름은 그 묶음의 카드 번호로 — 못 찾으면 못 읽은 문장).
FLIP_STOP = re.compile(r'\bIf\b|Otherwise|choose|decide|<hr>|Instead|unless|\bmay\b|Campaign Log|Resolve|Read |Check ', re.I)
FLIP_END = re.compile(r'^\(→R(\d+)\)(?: \(page \d+\))?\.?$')
FLIP_DIG = re.compile(r'^Discard cards from the top of the encounter deck until (?:an? |1 )?(?:\[\[(.+?)\]\] )?enemy is discarded(?: \((\d+) enemies instead if there are 3 or more players in the game\))?\.$')
FLIP_DIG_SPAWN = re.compile(r'^Spawn (?:that|each discarded) enemy (?:at|in) (?:the )?(.+?)\.$')
FLIP_DIG_DRAW = re.compile(r'^The lead investigator draws that enemy\.$')
FLIP_DIG_DOOM = re.compile(r'^Then,? place (\d+) doom on that enemy\.$')
FLIP_PUT_PLACES = re.compile(r'^Put (?:the )?set-aside (.+?)(?: locations?)? into play(?:,? if (?:it is|they are) not already in play)?\.$')
FLIP_REVEAL_ALL = re.compile(r'^Reveal each unrevealed location\.$')
FLIP_SPAWN_EACH = re.compile(r'^Spawn (?:1|a|one) set-aside (.+?) enemy at each of the following locations: (.+?)\.$')
FLIP_SET_INTO_DECK = re.compile(r'^Shuffle (the encounter discard pile and )?the set-aside (.+?) encounter set into the encounter deck\.$')
FLIP_PUT_IN = re.compile(r'^Put the set-aside (.+?)(?: enemy| asset| story card)? into play (?:in|at) (?:the )?(.+?)\.$')
FLIP_REVEAL = re.compile(r'^Reveal (?:the )?(.+?)(?: location)?\.$')
FLIP_MOVE_ALL = re.compile(r'^Move each investigator to (?:the )?(.+?)\.$')
FLIP_REMOVE = re.compile(r'^Remove (?:the )?(.+?) from the game\.$')
FLIP_SHUFFLE_COPIES = re.compile(
    r'^Shuffle (?:the encounter discard pile and )?(?:each set-aside copy|all set-aside copies|the set-aside copies|both set-aside copies) of (.+?) into the encounter deck(, along with the encounter discard pile)?\.$'
)
FLIP_SHUFFLE_ASIDE = re.compile(r'^Shuffle the set-aside (.+?) into the encounter deck(, along with the encounter discard pile)?\.$')
FLIP_CAMPAIGN_BAG = re.compile(r'^Add (\d+) \[(\w+)\] tokens? to the chaos bag for the remainder of the campaign\.$')
FLIP_DISCARD_ENEMIES = re.compile(r'^Discard each enemy in play\.$')
FLIP_ADVANCE = re.compile(r'^Advance the (act|agenda)\.$')
FLIP_PLAIN = (
    (re.compile(r'^Shuffle the encounter discard pile into the encounter deck\.$'), '조우 덱 버린 더미와 섞기'),
    (re.compile(r'^(?:Each investigator loses (?:all|each) of (?:their|his or her) clues|Discard all clues controlled by the investigators)\.$'), '조사자 단서 비우기'),
)
FLIP_TOKENS = {'skull': 'skull', 'cultist': 'cultist', 'tablet': 'tablet', 'elder_thing': 'elder_thing', 'elderthing': 'elder_thing', 'bless': 'bless', 'curse': 'curse', 'frost': 'frost'}


def named_all(card, kind, name):
    clean = re.sub(r'\s*<i>.*?</i>', '', name).strip().lower()
    _encounter_cards or encounter_card('')
    return sorted(
        code
        for code, other in _encounter_cards.items()
        if other.get('pack_code') == card.get('pack_code')
        and other.get('type_code') == kind
        and (other.get('name_en') or other.get('name') or '').lower() in (clean, 'the ' + clean)
    )


def place_codes(card, name):
    """장소 이름 → 번호(같은 묶음에 같은 이름의 판이 여럿이면 모두 '|' 로 — 탁자는 판에 있는 쪽을 쓴다). 없으면 다른 묶음에서 하나뿐인 것."""
    clean = re.sub(r'\s*<i>.*?</i>', '', name).strip().lower()
    _encounter_cards or encounter_card('')
    found = [
        code
        for code, other in _encounter_cards.items()
        if other.get('pack_code') == card.get('pack_code')
        and other.get('type_code') == 'location'
        and (other.get('name_en') or other.get('name') or '').lower() in (clean, 'the ' + clean)
    ]
    return '|'.join(sorted(found)) or pack_code_of(card, ('location',), name)


# 「Shuffle … the set-aside X encounter set into the encounter deck」 — 조우 세트의 영어 이름 → 세트 번호
_set_codes = {}


def set_code(name):
    if not _set_codes:
        meta = load(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'meta.json'))
        _set_codes.update(((row.get('name_en') or row.get('name') or '').lower(), code) for code, row in meta.get('encounters', {}).items())
    return _set_codes.get(name.strip().lower())


def name_list(text):
    return [part.strip() for part in re.split(r',\s*(?:and\s+)?|\s+and\s+', text) if part.strip()]


def codes_named(card, kinds, text):
    codes = [pack_code_of(card, kinds, name) for name in name_list(text)]
    return codes if codes and all(codes) else None


def flip_dig(card, parts, at):
    dig = FLIP_DIG.match(parts[at])
    after = parts[at + 1] if at + 1 < len(parts) else ''
    spawn, draw = FLIP_DIG_SPAWN.match(after), FLIP_DIG_DRAW.match(after)
    if not dig or not (spawn or draw):
        return None, 0
    where = '대표' if draw else pack_code_of(card, ('location',), spawn.group(1))
    if not where:
        return None, 0
    doom = FLIP_DIG_DOOM.match(parts[at + 2]) if at + 2 < len(parts) else None
    line = '조우 덱 버려 적 찾기 {} 1{} @ {}{}'.format(
        dig.group(1) or '적', ' 3인이상 ' + dig.group(2) if dig.group(2) else '', where, ' 파멸 ' + doom.group(1) if doom else ''
    )
    return line, 3 if doom else 2


def flip_one(card, part):
    """뒷면 문장 하나 → 세팅 일(여럿이면 '; ' 로). 못 읽으면 None."""
    plain = next((does for pattern, does in FLIP_PLAIN if pattern.match(part)), None)
    if plain:
        return plain
    found = FLIP_END.match(part)
    if found:
        return '결말 R' + found.group(1)
    spawn = FLIP_SPAWN.match(part) or BACK_LEAD_SPAWN.match(part)
    if spawn:
        enemy, place = pack_code_of(card, ('enemy',), spawn.group(1)), place_codes(card, spawn.group(2))
        return enemy and place and '시작 적: {} 1 @ {}'.format(enemy, place)
    found = FLIP_SPAWN_EACH.match(part)
    if found:
        places = [place_codes(card, name) for name in name_list(found.group(2))]
        enemies = named_all(card, 'enemy', found.group(1))
        enemies = enemies if len(enemies) >= len(places) else [pack_code_of(card, ('enemy',), found.group(1))] * len(places)
        return all(enemies) and all(places) and '; '.join('시작 적: {} 1 @ {}'.format(enemy, place) for enemy, place in zip(enemies, places))
    if FLIP_REVEAL_ALL.match(part):
        return '모든 장소 공개'
    found = FLIP_SET_INTO_DECK.match(part)
    if found and set_code(found.group(2)):
        return ('조우 덱 버린 더미와 섞기; ' if found.group(1) else '') + '따로 둔 세트 중 무작위 하나 조우 덱에 섞기 ' + set_code(found.group(2))
    found = FLIP_PUT_PLACES.match(part)
    if found:
        codes = [place_codes(card, name) for name in name_list(found.group(1))]
        return all(codes) and '; '.join('장소 이어 놓기 ' + code for code in codes)
    found = FLIP_PUT_IN.match(part)
    if found:
        what = pack_code_of(card, ('enemy',), found.group(1))
        place = pack_code_of(card, ('location',), found.group(2))
        if what and place:
            return '시작 적: {} 1 @ {}'.format(what, place)
        what = pack_code_of(card, ('asset', 'story', 'treachery'), found.group(1))
        return what and place and '카드 놓기 {} @ {}'.format(what, place)
    found = FLIP_REVEAL.match(part)
    if found:
        codes = [place_codes(card, name) for name in name_list(found.group(1))]
        return all(codes) and '장소 공개 ' + '|'.join(codes)
    found = FLIP_MOVE_ALL.match(part)
    if found:
        place = pack_code_of(card, ('location',), found.group(1))
        return place and '조사자 이동 ' + place
    found = FLIP_REMOVE.match(part)
    if found:
        place = codes_named(card, ('location',), found.group(1))
        if place:
            return '장소 없애기 ' + '|'.join(place)
        what = codes_named(card, ('enemy', 'asset', 'treachery'), found.group(1))
        return what and '게임에서 빼기 ' + '|'.join(what)
    found = FLIP_SHUFFLE_COPIES.match(part) or FLIP_SHUFFLE_ASIDE.match(part)
    if found:
        codes = codes_named(card, ('treachery', 'enemy'), found.group(1))
        if not codes:
            return None
        copies = [code for code in codes for _ in range(int((encounter_card(code) or {}).get('quantity') or 1))]
        with_pile = found.group(2) or part.startswith('Shuffle the encounter discard pile and ')
        return ('조우 덱 버린 더미와 섞기; ' if with_pile else '') + '따로 둔 카드에서 조우 덱에 섞기 ' + '|'.join(copies)
    found = FLIP_CAMPAIGN_BAG.match(part)
    if found and FLIP_TOKENS.get(found.group(2)):
        return '캠페인 주머니 {} +{}'.format(FLIP_TOKENS[found.group(2)], found.group(1))
    if FLIP_DISCARD_ENEMIES.match(part):
        return '판의 적 모두 버리기'
    found = FLIP_ADVANCE.match(part)
    if found:
        return '주요목적 다음' if found.group(1) == 'act' else '주요사건 다음'
    return None


def flip_lines(card):
    if card.get('type_code') not in ('agenda', 'act'):
        return []
    back = encounter_card(card.get('back_link') or '')
    if back and back.get('type_code') in ('enemy', 'location', 'asset'):
        return back_card_lines(card, back)
    text = card.get('back_text_en') or card.get('back_text') or ''
    only = FLIP_GO.match(FLIP_TAGS.sub('', text).strip())
    if only:
        return ['넘기면: 결말 R' + only.group(1)]
    if not text or HANGUL.search(text):
        return []
    head, *rest = re.split(r'<hr\s*/?>', text)
    parts = sentences(FLIP_TAGS.sub('', head).replace('\n', ' '))
    done, at = [], 0
    while at < len(parts):
        if FLIP_STOP.search(parts[at]):
            break
        dug, used = flip_dig(card, parts, at)
        made = dug or flip_one(card, parts[at])
        if not made:
            break
        done.append(made)
        at += used or 1
    if not done:
        return []
    left = [FLIP_LEFT.format(card.get('name') or card['code'])] if at < len(parts) or rest else []
    return ['넘기면: ' + line for line in done + left]


# 12-14 망령 「시나리오마다 있는 선택지들은 자동화 다 되있어?」 → 「할거 계속 해」: 주요사건 · 주요목적 뒷면의 「… must decide (choose one):」 선택지.
# 선택지마다 한 칸(` | `) — 결말로 가는 것(→R1)은 「결말 R1」, 모두가 피해 · 공포를 받는 것 · 대표 조사자가 받는 것은 그 일, 그 밖은 「손으로」.
# 단추의 글(선택지 이름)은 적지 않는다 — 탁자가 카드 뒷면 글의 선택지 줄을 차례대로 쓴다. 고르는 것은 사람이고 탁자는 기록 · 읽힌 일만 한다.
FLIP_DECIDE = re.compile(r'must decide(?: \(choose one\))?[:.](.*)$')
FLIP_RESOLUTION = re.compile(r'\(→R(\d+)\)')
FLIP_MORE = re.compile(r'→R|^By choosing')
FLIP_OPTIONS = (
    (re.compile(r'^Each (?:undefeated |surviving )?investigator takes (\d+) damage and (\d+) horror\.$'), lambda found: '모두: 피해 +{}; 공포 +{}'.format(found.group(1), found.group(2))),
    (re.compile(r'^Each (?:undefeated |surviving )?investigator takes (\d+) (damage|horror)\.$'), lambda found: '모두: {} +{}'.format(TAKE_WORDS[found.group(2)], found.group(1))),
    (re.compile(r'^the lead investigator takes (\d+) (damage|horror)\.?$', re.I), lambda found: '대표: {} +{}'.format(TAKE_WORDS[found.group(2)], found.group(1))),
)
FLIP_CHOICE_HEAD = '넘기면 고르기: '
FLIP_TAGS = re.compile(r'<[^>]+>')


def flip_option(text):
    resolution = FLIP_RESOLUTION.search(text)
    if resolution:
        return '결말 R' + resolution.group(1)
    clean = FLIP_TAGS.sub('', text).strip()
    for pattern, make in FLIP_OPTIONS:
        found = pattern.match(clean)
        if found:
            return make(found)
    return '손으로'


def flip_choice_options(lines, inline):
    """고르기 줄 다음의 선택지들. 「- 」 줄마다 하나(결말 표시가 다음 줄에 오면 붙인다), 한 줄에 「Either A, or B.」로 적힌 것은 둘로."""
    options = []
    for line in lines:
        if line.startswith('- '):
            options.append(line[2:])
        elif options and FLIP_MORE.search(line):
            options[-1] += ' ' + line
        else:
            break
    if not options and inline.strip().startswith('Either ') and ', or ' in inline:
        options = inline.strip()[len('Either ') :].split(', or ')
    return options


def flip_choice_lines(card):
    if card.get('type_code') not in ('agenda', 'act'):
        return []
    text = card.get('back_text_en') or card.get('back_text') or ''
    if not text or HANGUL.search(text):
        return []
    lines = text.split('\n')
    start = next((index for index, line in enumerate(lines) if FLIP_DECIDE.search(line)), -1)
    if start < 0:
        return []
    options = flip_choice_options(lines[start + 1 :], FLIP_DECIDE.search(lines[start]).group(1))
    return [FLIP_CHOICE_HEAD + ' | '.join(flip_option(option) for option in options)] if len(options) > 1 else []


# 12-17 08:36 망령 「더더 해」: 뒷면이 「(기록지를 보고) - 이면 (→R2) / - 아니면 (→R1)」뿐인 카드 → 「넘기면 갈림」(답을 누르면 그 결말).
# 글은 한국어 덧붙임(data/kotext.json)이 있으면 그것으로 — 이야기 글이 섞인 뒷면은 안 읽는다(뒷면 창을 보고 손으로).
BRANCH_HEAD = re.compile(r'^(?:Check (?:the )?Campaign Log\.?|캠페인 기록지를 확인(?:한다|합니다)\.?)$')
BRANCH_LINE = re.compile(r'^-\s*(.+?)\s*(?:(?:,\s*)?(?:proceed to|go to)\s*)?\((?:→|->)(?:R|결)(\d+)\)\s*(?:로 진행한다|로 진행합니다|으로 진행한다)?\.?$')
_kotext = {}


def korean_back(code):
    if not _kotext:
        path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'kotext.json')
        _kotext.update(load(path) if os.path.exists(path) else {})
        _kotext.setdefault('', {})
    return (_kotext.get(code) or {}).get('back_text') or ''


def branch_options(text):
    lines = [re.sub(r'<[^>]+>', '', line).strip() for line in text.split('\n') if line.strip()]
    if lines and BRANCH_HEAD.match(lines[0]):
        lines = lines[1:]
    options = [BRANCH_LINE.match(line) for line in lines]
    if len(options) < 2 or not all(options):
        return None
    return [(re.sub(r'[,:]\s*$', '', found.group(1)).strip(), found.group(2)) for found in options]


# 「If X: / (이야기 글) / (→R2) / Otherwise: / … / (→R1)」 — 조건 줄 다음의 이야기 글은 건너뛰고, 그 뒤 처음 나오는 결말을 그 답으로.
BRANCH_COND = re.compile(r'^(?:-\s*)?((?:If|Otherwise)\b.*?|.*?(?:면|않으면|경우))\s*:$')
BRANCH_ALONE = re.compile(r'\((?:→|->)(?:R|결)(\d+)\)\.?$')


def branch_story_options(text):
    lines = [re.sub(r'<[^>]+>', '', line).strip() for line in text.split('\n') if line.strip()]
    options, label = [], None
    for line in lines:
        cond = BRANCH_COND.match(line)
        if cond:
            label = cond.group(1)
            continue
        end = BRANCH_ALONE.search(line)
        if end and label:
            options.append((label, end.group(1)))
            label = None
    return options if len(options) >= 2 else None


def flip_branch_lines(card):
    if card.get('type_code') not in ('agenda', 'act'):
        return []
    english = card.get('back_text_en') or ('' if HANGUL.search(card.get('back_text') or '') else card.get('back_text') or '')
    korean = korean_back(card['code']) or (card.get('back_text') if HANGUL.search(card.get('back_text') or '') else '')
    options = (
        (korean and branch_options(korean))
        or (english and branch_options(english))
        or (korean and branch_story_options(korean))
        or (english and branch_story_options(english))
    )
    if not options or len(set(at for _, at in options)) < 2:
        return []
    checks = 'Campaign Log' in english or '기록지' in korean
    question = '기록지를 보고 골라요' if checks else '어느 쪽인가요?'
    return ['넘기면 갈림: ' + question + ' | ' + ' | '.join('%s: 결말 R%s' % (label.replace('|', '/'), at) for label, at in options)]


# 12-14 망령 「할 수 있는거 전부 다 해」: 뒷면의 「Choose an investigator to take control of the set-aside X asset.」 → 「넘기면 맡기기: <카드>」.
# 그 문장만 읽는다(뒷면의 다른 일은 건드리지 않는다) — 탁자는 넘길 때 「누구에게 줄까요?」 창만 연다.
FLIP_GIVE = re.compile(r'[Cc]hoose an investigator to take control of the set-aside (.+?) (?:story )?asset\.')
FLIP_GIVE_HEAD = '넘기면 맡기기: '


def flip_give_lines(card):
    if card.get('type_code') not in ('agenda', 'act'):
        return []
    text = card.get('back_text_en') or card.get('back_text') or ''
    names = pack_names(card.get('pack_code'))
    found = [names.get(('asset', name.lower())) for name in FLIP_GIVE.findall('' if HANGUL.search(text) else text)]
    return [FLIP_GIVE_HEAD + code for code in found if code]


def attach_lines(card, text):
    """다른 카드에 붙는 카드의 「부착: 자산|적」 한 줄(처음 맞는 문장 하나). 붙는 대상은 「to」 뒤 첫 몇 낱말로 가른다 —
    장소 · 주요사건 · 재앙에 붙는 것과 뒷면으로 붙이는 것은 빼고, 「to it」은 카드 글에 적이 나오면 적, 아니면 자산."""
    if card.get('type_code') not in ATTACH_TYPES:
        return []
    for sentence in re.split(r'(?<=[.!])\s+|\n', text):
        found = ATTACH_TO.search(sentence)
        if not found:
            continue
        target = found.group(1).lower()
        lowered = sentence.lower()
        head = ' '.join(target.split()[:3])
        if any(word in head for word in ATTACH_SKIP):
            return []
        if 'treachery' in lowered or 'facedown' in lowered:
            continue
        if 'asset' in target or 'player card' in target:
            return ['부착: 자산']
        if 'enemy' in target:
            return ['부착: 적']
        if head.split()[0] in ('it', 'them'):
            if 'enemy' in lowered:
                return ['부착: 적']
            if 'location' in lowered:
                return []
            return ['부착: 자산'] if 'asset' in lowered or 'enemy' not in text.lower() else ['부착: 적']
    return []


# 12-17 05:16 팀원 제보(지하 세계의 포식자 주요사건 2a 「모든 적은 +1 전투와 +1 회피」): 판의 카드가 적에게 늘 붙여 주는 수치 → 「적 보정( 여기): …」.
ENEMY_MOD_ALL = re.compile(r'^Each (?:non-weakness )?enemy gets (.+)\.$')
ENEMY_MOD_TRAIT = re.compile(r'^Each \[\[([^\]]+)\]\] enemy gets (.+)\.$')
ENEMY_MOD_HERE = re.compile(r'^Each enemy (?:at|in) (?:the )?(.+?) gets (.+)\.$')
ENEMY_MOD_PART = re.compile(r'^(?:and )?([+-]\d+) (fight|evade|health)$')
ENEMY_MOD_WORDS = {'fight': '전투', 'evade': '회피', 'health': '체력'}


def enemy_mod_parts(text):
    parts = []
    for piece in re.split(r',\s*|\s+and\s+', text):
        found = ENEMY_MOD_PART.match(piece.strip())
        if not found:
            return ''
        parts.append('%s %s' % (ENEMY_MOD_WORDS[found.group(2)], found.group(1)))
    return '; '.join(parts)


def enemy_mod_lines(card, text):
    own = (card.get('name_en') or card.get('name') or '').lower()
    out = []
    for sentence in re.split(r'(?<=\.)\s+|\n', text):
        sentence = sentence.strip()
        whole = ENEMY_MOD_ALL.match(sentence)
        here = ENEMY_MOD_HERE.match(sentence)
        trait = ENEMY_MOD_TRAIT.match(sentence)
        if whole and enemy_mod_parts(whole.group(1)):
            out.append('적 보정: ' + enemy_mod_parts(whole.group(1)))
        elif trait and ' ' not in trait.group(1) and enemy_mod_parts(trait.group(2)):
            out.append('적 보정 특성 {}: {}'.format(trait.group(1), enemy_mod_parts(trait.group(2))))
        elif here and here.group(1).lower() in ('this location', 'attached location', own) and enemy_mod_parts(here.group(2)):
            out.append('적 보정 여기: ' + enemy_mod_parts(here.group(2)))
    return out


# 12-17 07:59 「더 자동화 할거 없나 검토」: 장소의 「[action]: Test [skill] (N). …」(35장) — 장소 창에 그 판정을 여는 단추(행동 1). 판정 뒤의 일은 카드 글대로.
# 12-19 망령 「장소에 다는 단추 … 비슷한 것들 좀 있지 않나?」: 장소의 [action] · [fast] 능력 가운데 비용과 하는 일이 꼴이 정해진 것을 장소 창의 단추로
# (그 장소에 선 내 조사자만 — room/table.js placeButtonOffer). 「(모두 합쳐) 라운드에 한 번」은 탁자 하나에 센다(state pressButton). 못 읽는 문장이 하나라도 있으면 만들지 않는다.
PLACE_ABILITY = re.compile(r'^((?:\[action\])+|\[fast\]):? ?(.*?): (.+?)(?: \((Group limit|Limit) once per (round|turn|game)\.?\))?$')
PLACE_COSTS = (
    (re.compile(r'^$'), lambda found: ([], '')),
    (re.compile(r'^(?:During your turn, )?[Ss]pend (\d) resources?$'), lambda found: (['필요 자원 ' + found.group(1), '자원 -' + found.group(1)], '자원 ' + found.group(1))),
    (re.compile(r'^Take (\d) (damage|horror)$'), lambda found: ([TAKE_WORDS[found.group(2)] + ' +' + found.group(1)], TAKE_WORDS[found.group(2)] + ' ' + found.group(1))),
    (re.compile(r'^Draw the top card of the encounter deck$'), lambda found: (['조우 카드 뽑기 1'], '조우 카드 1장')),
)
PLACE_DOES = (
    (re.compile(r'^Draw (\d) cards?\.$'), lambda found: ['카드 뽑기 ' + found.group(1)]),
    (re.compile(r'^Gain (\d) resources?\.$'), lambda found: ['자원 +' + found.group(1)]),
    (re.compile(r'^Draw (\d) cards? and gain (\d) resources?\.$'), lambda found: ['카드 뽑기 ' + found.group(1), '자원 +' + found.group(2)]),
    (re.compile(r'^Heal (\d) (damage|horror)\.$'), lambda found: [TAKE_WORDS[found.group(2)] + ' -' + found.group(1)]),
    (re.compile(r'^Heal (\d) damage and (\d) horror\.$'), lambda found: ['피해 -' + found.group(1), '공포 -' + found.group(2)]),
    (re.compile(r'^Gain (\d) clues?(?: from the token (?:pool|bank))?\.$'), lambda found: ['단서 +' + found.group(1)]),
    (re.compile(r'^Discover (\d) clues? at (?:this location|THIS|your location)\.$'), lambda found: ['단서 발견 ' + found.group(1)]),
    (re.compile(r'^Place (\d) wards? on the (blue|green|red) agenda\.$'), lambda found: ['결계 +' + found.group(1) + ' ' + KEY_COLORS[found.group(2)]]),
)
PLACE_DOES_WORDS = (('카드 뽑기 ', '카드 '), ('자원 +', '자원 '), ('피해 -', '피해 치유 '), ('공포 -', '공포 치유 '), ('단서 +', '단서 '), ('단서 발견 ', '단서 발견 '), ('결계 +', '결계 '))


def place_button_lines(card, text):
    if card.get('type_code') != 'location':
        return []
    out = []
    for line in own_name(card, text).split('\n'):
        found = PLACE_ABILITY.match(re.sub(r'<[^>]+>', '', line).strip())
        if not found:
            continue
        actions, cost, does, group, limit = found.groups()
        paid = next((build(hit) for pattern, build in PLACE_COSTS for hit in [pattern.match(cost)] if hit), None)
        made = read_sentences(sentences(PARENS.sub('', does)), PLACE_DOES)
        if paid is None or not made:
            continue
        spend = actions.count('[action]')
        name = ' · '.join(next(word + effect[len(head):] for head, word in PLACE_DOES_WORDS if effect.startswith(head)) for effect in made)
        notes = ([paid[1]] if paid[1] else []) + (['행동 ' + str(spend)] if spend else [])
        # 12-19: 「(라운드 1회)」 · 「(게임 1회)」 = 조사자마다, Group limit 은 「(모두 …)」 — 탁자 하나에 센다(js/auto.js 단추 구문).
        once = ' (' + ('모두 ' if group == 'Group limit' else '') + ('게임' if limit == 'game' else '라운드') + ' 1회)' if limit else ''
        label = name + (' (' + ' · '.join(notes) + ')' if notes else '') + once
        out.append('단추 ' + label + ': ' + '; '.join(paid[0] + (['행동 -' + str(spend)] if spend else []) + made))
    return out


PLACE_TEST = re.compile(r'^\[action\]:? Test \[(willpower|intellect|combat|agility)\] \((\d+)\)\.(?: If you succeed, (.+))?')


def place_test_lines(card, text):
    if card.get('type_code') != 'location':
        return []
    return [place_test_line(found) for found in map(PLACE_TEST.match, re.sub(r'<[^>]+>', '', text).split('\n')) if found]


def place_test_line(found):
    """12-19: 성공한 뒤의 일이 장소 단추 표(PLACE_DOES)로 읽히면 「; 성공하면 …」 을 붙인다(아케이드 「단서 1을 얻는다」)."""
    line = '장소 판정: {} {}'.format(SKILL_WORDS[found.group(1)], found.group(2))
    does = found.group(3)
    made = read_sentences(sentences(PARENS.sub('', does[0].upper() + does[1:])), PLACE_DOES) if does else None
    return line + ('; 성공하면 ' + '; '.join(made) if made else '')


# 12-19 망령 「교섭 카드부터 … 다 제작해」(교섭 [행동] 약 120장 · 적/장소/이야기 자산의 「[행동]: 판정 (n). 성공하면 …」 약 85장):
# 카드의 [행동] 교섭 · 판정 능력을 그 카드의 단추 줄로 — 적 창 · 장소에 놓인 카드 창 · 장소 창 · 영역의 카드 창(room/table.js enemyButtons · attachedButtons).
# 틀은 하나(대가 → 행동 → 판정 → 성공하면 · 실패하면), 성공한 뒤의 일은 카드마다 달라 문장 표(PARLEY_DOES)로 읽는다.
# 읽히지 않는 대가(「If …」 조건 등)는 단추 이름에 「조건은 카드 글」로, 읽히지 않는 일은 「알림」으로 남긴다 — 판정 · 행동 · 대가는 탁자가 하고 나머지는 사람이.
PARLEY_SELF = r'(?:THIS|him|her|it|them|this enemy|this card|this story card)'
PARLEY_ABILITY = re.compile(r'^((?:\[action\])+)(.*)$')
PARLEY_QUOTED = re.compile(r'"(\[action\][^"]+)"')
PARLEY_COSTS = (
    (re.compile(r'^$'), lambda found: ([], '')),
    (re.compile(r'^Spend (\d+) resources?$'), lambda found: (['필요 자원 ' + found.group(1), '자원 -' + found.group(1)], '자원 ' + found.group(1))),
    (re.compile(r'^Spend (\d+) \[per_investigator\] resources?$'),
     lambda found: (['필요 자원 ' + found.group(1) + '인원', '자원 -' + found.group(1) + '인원'], '자원 ' + found.group(1) + '인원')),
    (re.compile(r'^Spend (\d+) clues?$'), lambda found: (['필요 단서 ' + found.group(1), '단서 -' + found.group(1)], '단서 ' + found.group(1))),
    (re.compile(r'^Spend (\d+) \[per_investigator\] clues?$'),
     lambda found: (['필요 단서 ' + found.group(1) + '인원', '단서 -' + found.group(1) + '인원'], '단서 ' + found.group(1) + '인원')),
    (re.compile(r'^Take (\d+) (damage|horror)$'), lambda found: ([TAKE_WORDS[found.group(2)] + ' +' + found.group(1)], TAKE_WORDS[found.group(2)] + ' ' + found.group(1))),
    (re.compile(r'^Choose and discard (\d+|a|an) cards? from your hand$'),
     lambda found: (['필요 손 ' + parley_count(found.group(1)), '손 ' + parley_count(found.group(1)) + '장 골라 버리기'], '손 ' + parley_count(found.group(1)) + '장 버리기')),
    (re.compile(r'^Discard (\d+) cards? at random from your hand$'),
     lambda found: (['필요 손 ' + found.group(1), '손 무작위 버리기 ' + found.group(1)], '손 무작위 ' + found.group(1) + '장')),
    (re.compile(r'^Discard the top (\d+) cards? of your deck$'), lambda found: (['덱 버리기 ' + found.group(1)], '덱 위 ' + found.group(1) + '장 버리기')),
    # 12-19 「계속」(교섭 알림): 장소에 단서가 없을 때 · 이 카드 소진 · 자산 하나 버리기.
    (re.compile(r'^If there are no clues on (?:the )?(?:THIS|this location|your location)$'), lambda found: (['필요 내 장소 단서 없음'], '단서 없을 때')),
    (re.compile(r'^If there are no clues on (?:the )?THIS, take (\d+) (damage|horror)$'),
     lambda found: (['필요 내 장소 단서 없음', TAKE_WORDS[found.group(2)] + ' +' + found.group(1)], '단서 없을 때 · ' + TAKE_WORDS[found.group(2)] + ' ' + found.group(1))),
    (re.compile(r'^Exhaust THIS$'), lambda found: (['필요 준비됨', '소진'], '소진')),
    (re.compile(r'^Discard an asset you control(?: from play)?$'), lambda found: (['자산 골라 버리기'], '자산 1장 버리기')),
    # 12-20 망령 「어 뭐 해봐」([행동] 카드 전용 단추): 같은 장소의 조사자들이 모아 내는 단서(많이 가진 사람부터 — room/state groupPay).
    (re.compile(r'^(?:Investigators at (?:THIS|this location|your location|[A-Z][\w\'. -]+?) )?[Ss]pend (\d+) (\[per_investigator\] )?clues?,? as a group$'),
     lambda found: (['필요 같은 장소 단서 %s%s' % (found.group(1), '인원' if found.group(2) else ''), '같은 장소 단서 -%s%s' % (found.group(1), '인원' if found.group(2) else '')],
                    '함께 단서 %s%s' % (found.group(1), '인원' if found.group(2) else ''))),
    (re.compile(r'^Place (\d+) of your clues on (?:attached|your) location$'), lambda found: (['필요 단서 ' + found.group(1), '단서 놓기 ' + found.group(1)], '단서 %s 놓기' % found.group(1))),
    (re.compile(r'^Spend (\d+) clues? and (\d+) resources?$'),
     lambda found: (['필요 단서 ' + found.group(1), '필요 자원 ' + found.group(2), '단서 -' + found.group(1), '자원 -' + found.group(2)],
                    '단서 %s · 자원 %s' % (found.group(1), found.group(2)))),
)
PARLEY_TEST = re.compile(
    r'^(?:[Yy]ou may )?[Tt]est (?:either )?\[(\w+)\] ?(?:\((\d+|X)\) )?(?:or \[(\w+)\] ?)?\((\d+|X)\)(?: to [^.]+| \(X is [^)]*\))?\.$'
)
PARLEY_ANY = re.compile(r'^Test any skill \((\d+)\)\.$')
PARLEY_DOES = (
    (re.compile(r'^[Aa]dd %s to the victory display$' % PARLEY_SELF), lambda card, found: ['이 카드 승점 더미로']),
    (re.compile(r'^[Tt]ake control of %s$' % PARLEY_SELF), lambda card, found: ['이 카드 조종']),
    (re.compile(r'^[Dd]iscard %s$' % PARLEY_SELF), lambda card, found: ['이 카드 버리기']),
    (re.compile(r'^[Rr]emove %s from the game$' % PARLEY_SELF), lambda card, found: ['이 카드 게임에서 빼기']),
    (re.compile(r'^[Ss]et %s aside, out of play$' % PARLEY_SELF), lambda card, found: ['이 카드 따로 두기']),
    (re.compile(r'^(?:[Aa]utomatically )?[Ee]vade %s$' % PARLEY_SELF), lambda card, found: ['이 적 회피']),
    (re.compile(r'^[Ee]xhaust %s$' % PARLEY_SELF), lambda card, found: ['이 적 소진']),
    (re.compile(r'^[Dd]eal (\d+) damage to %s$' % PARLEY_SELF), lambda card, found: ['이 적 피해 ' + found.group(1)]),
    (re.compile(r'^[Dd]eal %s (\d+) damage$' % PARLEY_SELF), lambda card, found: ['이 적 피해 ' + found.group(1)]),
    (re.compile(r'^[Rr]emove all doom from %s$' % PARLEY_SELF), lambda card, found: ['이 카드 파멸 모두 제거']),
    (re.compile(r'^[Rr]emove (\d+) doom from %s$' % PARLEY_SELF), lambda card, found: ['이 카드 파멸 -' + found.group(1)]),
    (re.compile(r'^[Tt]ake control of (\d+) of the clues on %s$' % PARLEY_SELF), lambda card, found: ['이 카드 단서 가져오기 ' + found.group(1)]),
    (re.compile(r'^[Pp]lace (\d+) of your clues on %s$' % PARLEY_SELF), lambda card, found: ['이 카드에 내 단서 ' + found.group(1)]),
    (re.compile(r'^[Ff]or each point you succeed by, place 1 (clue|resource) on %s$' % PARLEY_SELF),
     lambda card, found: ['이 카드 %s 차이만큼' % ('단서' if found.group(1) == 'clue' else '자원')]),
    (re.compile(r'^[Pp]lace (\d+) (clue|resource)s?(?: from the token (?:bank|pool))? on %s$' % PARLEY_SELF),
     lambda card, found: ['이 카드 %s +%s' % ('단서' if found.group(2) == 'clue' else '자원', found.group(1))]),
    (re.compile(r'^(?:[Tt]hen, )?[Ii]f there are no clues on %s, (add %s to the victory display|discard %s)$' % (PARLEY_SELF, PARLEY_SELF, PARLEY_SELF)),
     lambda card, found: ['이 카드 단서 없음이면 ' + ('승점 더미로' if found.group(1).startswith('add') else '버리기')]),
    (re.compile(r'^(?:[Tt]hen, )?[Ii]f there (?:are|is) (\d+) (\[per_investigator\] )?(clue|resource)s?(?: or more)? on %s, (add %s to the victory display|take control of %s)$'
                % (PARLEY_SELF, PARLEY_SELF, PARLEY_SELF)),
     lambda card, found: ['이 카드 %s %s%s 이상이면 %s' % ('단서' if found.group(3) == 'clue' else '자원', found.group(1), '인원' if found.group(2) else '',
                                                    '승점 더미로' if found.group(4).startswith('add') else '조종')]),
    # 12-19 「남은 추가 작업 계속 진행」: 경보 낮추기 · 이 적에 파멸.
    (re.compile(r'^[Rr]educe your alarm level by (\d+)$'), lambda card, found: ['경보 -' + found.group(1)]),
    (re.compile(r'^[Pp]lace (\d+) doom on (?:%s)$' % PARLEY_SELF), lambda card, found: ['이 카드 파멸 +' + found.group(1)]),
    (re.compile(r'^[Dd]raw (\d+) cards?$'), lambda card, found: ['카드 뽑기 ' + found.group(1)]),
    (re.compile(r'^[Gg]ain (\d+) resources?$'), lambda card, found: ['자원 +' + found.group(1)]),
    (re.compile(r'^[Gg]ain (\d+) clues?$'), lambda card, found: ['단서 +' + found.group(1)]),
    (re.compile(r'^(?:.*; )?[Rr]emember that you (?:have )?"(.+?)\.?"$'), lambda card, found: ['알림 기억해 두세요 — “%s”' % found.group(1).rstrip('.')]),
    (re.compile(r'^[Ii]n the "(.+?)" section of the Campaign Log, record (.+)$'),
     lambda card, found: ['알림 캠페인 기록지 「%s」에 %s 을(를) 적어 주세요' % (found.group(1), found.group(2))]),
    (re.compile(r'^It does not ready during the next upkeep phase$'), lambda card, found: ['알림 다음 정비 단계에 준비되지 않아요']),
    (re.compile(r'^[Tt]ake (\d+) (damage|horror)$'), lambda card, found: [TAKE_WORDS[found.group(2)] + ' +' + found.group(1)]),
    (re.compile(r'^[Dd]iscover (\d+) clues? (?:at|from) your location$'), lambda card, found: ['단서 발견 ' + found.group(1)]),
    (re.compile(r'^(?:%s|he|she|they|[A-Z][\w.\' -]+) attacks you$' % PARLEY_SELF),
     lambda card, found: ['이 적의 공격'] if card.get('type_code') == 'enemy' else None),
    (re.compile(r'^[Ff]lip %s(?: over)? and resolve (?:its|his|her|the) (?:text|other side)(?: on (?:its|his|her) other side)?$' % PARLEY_SELF),
     lambda card, found: ['뒷면 이야기']),
    (re.compile(r'^CODEX:(\w+)$'), lambda card, found: ['안내 항목 %s' % found.group(1)]),
    # 12-20 망령 「어 뭐 해봐」([행동] 카드 전용 단추 — action_line): 교섭 · 판정이 아닌 [행동] 능력에 자주 나오는 문장.
    (re.compile(r'^[Hh]eal (\d+) (damage|horror)$'), lambda card, found: [TAKE_WORDS[found.group(2)] + ' -' + found.group(1)]),
    (re.compile(r'^[Hh]eal (\d+) damage and (\d+) horror$'), lambda card, found: ['피해 -' + found.group(1), '공포 -' + found.group(2)]),
    (re.compile(r'^[Dd]raw the top card of the encounter deck$'), lambda card, found: ['조우 카드 뽑기 1']),
    (re.compile(r'^[Dd]iscard the top (\d+) cards? of the encounter deck$'), lambda card, found: ['조우 덱 위 버리기 ' + found.group(1)]),
    (re.compile(r'^[Ss]earch the encounter deck and discard pile for an? \[\[(\w+)\]\] enemy and draw it$'), lambda card, found: ['특성 적 찾아 뽑기 ' + found.group(1)]),
    (re.compile(r'^[Pp]lace (\d+) doom (?:here|on (?:THIS|this location))$'), lambda card, found: ['이 카드 파멸 +' + found.group(1)]),
    (re.compile(r'^[Dd]iscover (\d+) clues? (?:at|from) (?:THIS|this location)$'),
     lambda card, found: ['단서 발견 ' + found.group(1)] if card.get('type_code') == 'location' else None),
    (re.compile(r'^[Aa]utomatically evade each \[\[(\w+)\]\] enemy(?: at your location)?$'), lambda card, found: ['회피 자동 모두 특성 ' + found.group(1)]),
    (re.compile(r'^[Aa]utomatically evade each enemy(?: at your location)?$'), lambda card, found: ['회피 자동 모두']),
    (re.compile(r'^[Dd]raw (\d+) cards? and take (\d+) (damage|horror)$'), lambda card, found: ['카드 뽑기 ' + found.group(1), TAKE_WORDS[found.group(3)] + ' +' + found.group(2)]),
    (re.compile(r'^[Gg]ain (\d+) resources? and draw (\d+) cards?$'), lambda card, found: ['자원 +' + found.group(1), '카드 뽑기 ' + found.group(2)]),
    (re.compile(r'^[Mm]ove to a connecting location$'), lambda card, found: ['이어진 장소로 이동']),
    # 12-21 검토(장소 [행동] 능력 남은 것): 덱 찾기 · 띄어 쓴 특성 · 이 장소에 단서 놓기 · 이 장소 단서 발견.
    (re.compile(r'^[Ss]earch the top (\d+) cards of your deck for .+? and (?:add it to your hand|draw it)$'), lambda card, found: ['덱 검색 ' + found.group(1)]),
    (re.compile(r'^[Ss]earch your deck for .+? and (?:add it to your hand|draw it)$'), lambda card, found: ['덱 검색 모두']),
    (re.compile(r'^[Ss]huffle your deck$'), lambda card, found: []),
    (re.compile(r'^[Aa]utomatically evade each \[\[(\w+ \w+)\]\] enemy(?: at your location)?$'), lambda card, found: ['회피 자동 모두 특성 ' + found.group(1).replace(' ', '_')]),
    (re.compile(r'^[Ss]earch the encounter deck and discard pile for an? \[\[(\w+ \w+)\]\] enemy and draw it$'),
     lambda card, found: ['특성 적 찾아 뽑기 ' + found.group(1).replace(' ', '_')]),
    (re.compile(r'^[Pp]lace (\d+) (\[per_investigator\] )?clues? on (?:THIS|this location) ?$'),
     lambda card, found: ['내 장소 단서 +%s%s' % (found.group(1), '인원' if found.group(2) else '')] if card.get('type_code') == 'location' else None),
    (re.compile(r'^[Dd]iscover (?:a|1) clue (?:at|from) this location$'), lambda card, found: ['단서 발견 1'] if card.get('type_code') == 'location' else None),
)
# 탁자에 할 일이 없는 문장(누가 쓸 수 있는지 · 기회 공격 없음 — 창의 단추는 같은 장소에서 누른다).
PARLEY_SKIP = re.compile(r'^(?:Any investigator(?: at [^.]+?)? may (?:trigger|activate) this (?:ability|action)|This (?:ability|action) (?:may be triggered|does not provoke)[^.]*)\.$')
# 이야기 글(「You listen to Ashleigh perform.」) — 할 일이 없는 문장은 건너뛴다.
PARLEY_FLAVOR = re.compile(r'(?i)^(?:You (?:listen|try|discuss|chat|show|attempt|manage)|The guest here)\b(?!.*\b(?:take|place|draw|gain|discard|add)\b)')
PARLEY_SPLIT = re.compile(r',? and (?=(?:take|place|draw|discard|add|exhaust|deal|move|remove|evade)\b)|\.+ (?=Then|If there|It does)')


def parley_count(word):
    return '1' if word in ('a', 'an') else word


def parley_named(card, text):
    """다른 카드의 이름(거실 「take control of Lita Chantler」) → 「조종하기 <번호>」."""
    found = re.match(r'^[Tt]ake control of (.+)$', text)
    code = found and pack_code_of(card, ('asset', 'story', 'enemy'), found.group(1).replace("'", '"'))
    return ['조종하기 ' + code] if code else None


def parley_does(card, text):
    """한 덩어리의 일(「If you succeed, …」의 뒤) → 일 목록. 못 읽는 조각이 있으면 None."""
    out = []
    for part in PARLEY_SPLIT.split(text.strip().rstrip('.')):
        part = PARENS.sub('', part.strip()).strip().rstrip('.')
        part = re.sub(r'^(?:If you succeed, )?[Ff]or each point you succeed by, place 1 (clue|resource) on', r'For each point you succeed by, place 1 \1 on', part)
        if PARLEY_FLAVOR.match(part):
            continue
        made = next((build(card, found) for pattern, build in PARLEY_DOES for found in [pattern.match(part)] if found), None)
        made = made or parley_named(card, part)
        if not made:
            return None
        out += made
    return out


def parley_parts(text):
    """「Parley.」 뒤의 문장들 → (판정 능력들, 난이도, 성공 글, 실패 글, 바로 하는 글들, 못 읽은 문장이 있나)."""
    skills, level, success, fail, now, loose = [], '', '', '', [], False
    text = re.sub(r'\.(["\u201d])', r'\1.', text)
    text = re.sub(r'\(\[codex\] (\w+)\)', r'CODEX:\1', text)
    for sentence in sentences(text):
        if PARLEY_SKIP.match(sentence):
            continue
        test = PARLEY_TEST.match(sentence)
        anyone = PARLEY_ANY.match(sentence)
        succeed = re.match(r'^If (?:you succeed|successful|you are successful), (.+)$', sentence)
        failed = re.match(r'^If you fail, (.+)$', sentence)
        if test and not skills:
            skills = [SKILL_WORDS[word] for word in (test.group(1), test.group(3)) if word in SKILL_WORDS]
            level = test.group(4) or test.group(2)
        elif anyone and not skills:
            skills, level = list(SKILL_WORDS.values()), anyone.group(1)
        elif succeed and not success:
            success = succeed.group(1)
        elif failed and not fail:
            fail = failed.group(1)
        elif re.match(r'^For each point you succeed by, ', sentence):
            success = (success + '. ' if success else '') + sentence
        elif success and re.match(r'^(?:Then, )?[Ii]f there (?:are|is) ', sentence):
            success += '. ' + sentence
        elif success and re.match(r'^Then, ', sentence):
            success += '. ' + sentence
        elif sentence.startswith('(') or (not skills and not success):
            now.append(sentence)
        else:
            loose = True
    return skills, level, success, fail, now, loose


def parley_line(card, ability):
    """「[action] 대가: Parley. …」 한 능력 → 단추 줄들(판정 능력이 둘이면 둘)."""
    found = PARLEY_ABILITY.match(ability)
    if not found:
        return []
    actions, rest = found.group(1).count('[action]'), found.group(2).strip()
    cost, body = ('', rest[1:].strip()) if rest.startswith(':') else (rest.split(': ', 1) if ': ' in rest else ('', rest))
    parley = body.startswith('Parley.')
    body = body[len('Parley.'):].strip() if parley else body
    once = re.search(r' ?\((Group limit|Limit) once per (round|game)\.?\)$', body)
    body = body[:once.start()] if once else body
    paid = next((build(hit) for pattern, build in PARLEY_COSTS for hit in [pattern.match(cost.strip())] if hit), None)
    skills, level, success, fail, now, loose = parley_parts(body)
    if not parley and not skills:
        return []
    each = [parley_does(card, sentence) for sentence in now]
    done = None if None in each else [step for steps in each for step in steps]
    won = parley_does(card, success) if success else []
    lost = parley_does(card, fail) if fail else []
    tell = done is None or won is None or lost is None or loose
    steps = (paid[0] if paid else []) + ['행동 -%d' % actions]
    after = (['성공하면 ' + ' 그리고 '.join(won)] if won else []) + (['실패하면 ' + ' 그리고 '.join(lost)] if lost else [])
    after += (['알림 「%s」의 나머지 글은 카드대로 해 주세요' % (card.get('name') or '')] if tell else [])
    notes = ([paid[1]] if paid and paid[1] else []) + ['행동 %d' % actions] + ([] if paid else ['대가 · 조건은 카드 글'])
    limit = ' (' + ('모두 ' if once.group(1) == 'Group limit' else '') + ('게임' if once.group(2) == 'game' else '라운드') + ' 1회)' if once else ''
    head = '교섭' if parley else '판정'
    if not skills:
        return ['단추 %s — %s (%s)%s: %s' % (head, parley_label(done), ' · '.join(notes), limit, '; '.join(steps + (done or []) + after))]
    return ['단추 %s — %s 판정 (%s) (%s)%s: %s' % (head, skill, level, ' · '.join(notes), limit, '; '.join(steps + ['판정 %s %s' % (skill, level)] + after))
            for skill in skills]


def parley_label(done):
    """판정이 없는 교섭 단추의 이름: 첫 일을 짧게(「승점 더미로」 · 「단서 가져오기 1」 · 「조종하기」), 못 읽었으면 「카드 글대로」."""
    first = next((step for step in done or [] if not step.startswith(('알림 ', '안내 항목 '))), '')
    codex = next((step for step in done or [] if step.startswith('안내 항목 ')), '')
    if not first and codex:
        return '캠페인 안내 ' + '「' + codex.split(' ')[-1] + '」'
    if first.startswith('조종하기 '):
        return '조종하기'
    # 12-20: 「이 카드 단서 +2」(카드 위에 놓기)는 「단서 2 얻기」가 아니다.
    placed = re.match(r'^이 카드 (단서|자원|파멸) \+(\d+)$', first)
    if placed:
        return '이 카드에 %s %s' % placed.groups()
    hit = re.match(r'^이 적 피해 (\d+)$', first)
    if hit:
        return '이 적에게 피해 ' + hit.group(1)
    plain = re.sub(r'^이 (?:카드|적) ', '', first)
    worded = next((re.sub(pattern, word, plain) for pattern, word in PARLEY_LABELS if re.match(pattern, plain)), plain)
    return worded or '카드 글대로'


PARLEY_LABELS = ((r'^(단서|자원) \+(\d+)$', r'\1 \2 얻기'), (r'^(피해|공포) \+(\d+)$', r'\1 \2 받기'), (r'^(피해|공포) -(\d+)$', r'\1 \2 치유'), (r'^단서 가져오기 (\d+)$', r'단서 \1 가져오기'))


def parley_lines(card, text, made):
    """판정 · 교섭 능력이 있는 카드의 단추 줄. 장소 판정 · 장소 단추 · 재앙 판정 단추가 이미 읽은 줄과 손으로 적은 장소 판정이 있는 카드는 건너뛴다."""
    kind = card.get('type_code')
    if kind not in ('enemy', 'asset', 'story', 'location', 'treachery', 'act', 'agenda'):
        return []
    # 플레이어 카드(약점 적 말고)의 [행동] 판정은 카드 단추 · 「행동 …」 줄의 몫이다 — 조우 세트에 든 카드(이야기 자산 「재즈」 멀리건 등)만.
    if not card.get('encounter_code') and kind != 'enemy':
        return []
    if any(line.startswith('장소 판정: ') for line in manual_card_lines(card['code'])):
        return []
    out = []
    for line in own_name(card, text).split('\n'):
        bare = re.sub(r'<[^>]+>', '', line).strip()
        quoted = PARLEY_QUOTED.search(bare.replace('\u201c', '"').replace('\u201d', '"'))
        ability = quoted.group(1) if quoted else bare
        if not ability.startswith('[action]') or 'Resign' in ability:
            continue
        # 12-20: 장소 판정 · 재앙 판정 단추가 실제로 읽은 능력만 건너뛴다(전에는 꼴만 맞으면 다른 종류 카드도 건너뛰어 꿈속의 르뤼에 · 불이야! 등 26장이 빠졌다).
        if (kind == 'location' and (PLACE_TEST.match(ability) or place_button_lines(card, ability))) or treachery_action_lines(card, ability):
            continue
        if kind in ('treachery', 'act', 'agenda') and any(line.startswith('단추 ') for line in made):
            continue
        tested = 'Parley' in ability or 'Test ' in ability or 'test ' in ability
        # 손으로 단추를 적은 카드(auto_manual.json — 클로버 클럽 바 · 과외 활동 1막 등)는 그 단추가 이 능력의 몫이다.
        # 12-20 창궐을 억제하라(감염 장소가 얻는 봉인 능력): 주요사건 · 주요목적은 손으로 적은 단추가 있으면 판정 능력도 그 단추의 몫이다.
        manual_button = any(line.startswith('단추 ') for line in manual_card_lines(card['code']))
        if manual_button and (not tested or kind in ('act', 'agenda')):
            continue
        lines = parley_line(card, ability) if tested else action_line(card, ability)
        out += [line for line in lines if not hand_opens_test(card, line)]
    return out


# 12-22 망령 「차례대로 전부」(장소 묶음): 손으로 적은 단추가 같은 판정(능력 · 난이도)을 이미 열면 글에서 만든 단추는 만들지 않는다(같은 능력이 두 벌로 떴다).
TEST_STEP = re.compile(r'판정 (?:의지|지식|힘|민첩) \d+(?!\d)')


def hand_opens_test(card, line):
    found = TEST_STEP.search(line)
    # 「판정 의지 X = 5 - …」처럼 난이도를 셈으로 적은 손 줄도 같은 판정이다(고대 제단 11623).
    same = found and re.sub(r' (\d+)$', r' (?:X = )?\1', found.group()) + r'(?!\d)'
    return bool(found) and any(
        mine.startswith('단추 ') and re.search(same, mine) for mine in manual_card_lines(card['code'])
    )


# 12-20 망령 「어 뭐 해봐」(전용 단추가 없던 [행동] 조우 카드 529장): 교섭 · 판정이 아닌 [행동] 능력도 같은 틀의 단추 「단추 능력 — …」로.
# 앞에서부터 읽히는 문장까지 탁자가 하고(대가 · 행동 · 일), 처음 못 읽은 문장부터는 「알림」(그 뒤는 앞 문장에 기대는 일이 많아 읽지 않는다).
# 대가도 일도 하나도 못 읽으면 만들지 않는다 — 그런 카드는 탁자의 「[행동] 능력 쓰기 — 행동 1만 빼기」(room/table.js manualActOffer)로.
ACTION_ONCE = re.compile(r' ?\((Group limit|Limit|Max) once per (round|turn|game)\.?\)\.?$')


def action_line(card, ability):
    # 탑승물 옮기기(조우 카드 먼저)는 탑승물 창이 한다 — 단추를 또 만들지 않는다.
    if VEHICLE_MOVE.match(re.sub(r'<[^>]+>', '', ability).strip()) and 'Vehicle' in (card.get('traits_en') or card.get('traits') or ''):
        return []
    found = PARLEY_ABILITY.match(ability)
    actions, rest = found.group(1).count('[action]'), found.group(2).strip()
    cost, body = ('', rest[1:].strip()) if rest.startswith(':') else (rest.split(': ', 1) if ': ' in rest else (None, rest))
    if cost is None:
        return []
    once = ACTION_ONCE.search(body)
    body = body[:once.start()] if once else body
    paid = next((build(hit) for pattern, build in PARLEY_COSTS for hit in [pattern.match(cost.strip())] if hit), None)
    body = re.sub(r'\([^)]*\)', '', re.sub(r'\(\[codex\] (\w+)\)', r'CODEX:\1', body))
    steps, tell = [], False
    for sentence in sentences(body):
        if PARLEY_SKIP.match(sentence) or PARLEY_FLAVOR.match(sentence):
            continue
        made = parley_does(card, sentence)
        if made is None:
            tell = True
            break
        steps += made
    real = [step for step in steps if not step.startswith('알림 ')]
    if not real and not (paid and paid[1]):
        return []
    # 12-22: 하는 일을 하나도 못 읽었는데 손으로 적은 행동 · 단추 줄이 있거나 탐사(장소 창 「탐사」 단추)면 빈 단추를 또 만들지 않는다.
    if not real and (body.startswith('Explore') or any(line.startswith(('행동 ', '단추 ')) for line in manual_card_lines(card['code']))):
        return []
    notes = ([paid[1]] if paid and paid[1] else []) + ['행동 %d' % actions] + ([] if paid else ['대가 · 조건은 카드 글'])
    limit = ' (' + ('모두 ' if once.group(1) == 'Group limit' else '') + ('게임' if once.group(2) == 'game' else '라운드') + ' 1회)' if once else ''
    after = ['알림 「%s」의 나머지 글은 카드대로 해 주세요' % (card.get('name') or '')] if tell else []
    label = parley_label(real) if real else '카드 글대로'
    return ['단추 능력 — %s (%s)%s: %s' % (label, ' · '.join(notes), limit, '; '.join((paid[0] if paid else []) + ['행동 -%d' % actions] + steps + after))]


# 12-21 망령 「자동화 더 할 수 있는거 하고」(검토 — 구문이 한 줄도 없던 플레이어 자산 402장 · 조우 자산의 반응 / 신속): 자산의 [행동] · [신속] · [반응] 능력을 단추로.
# 대가(끝에서부터 읽히는 조각 — 소진 · 사용 토큰 · 자원 · 단서 · 피해/공포 받기 · 손 버리기 · 이 카드 버리기)는 표 PLAYER_COSTS, 하는 일은 표 PLAYER_DOES.
# 앞에서부터 읽히는 문장까지 하고 못 읽은 데부터는 알림(action_line 과 같은 약속). 대가만 읽혀도 단추를 만든다(소진 · 토큰 셈은 탁자가, 나머지는 카드 글대로).
# 언제 터지는지(반응의 때 · 「During …」)는 사람이 본다 — 읽힌 때만 「때 …」. 다른 읽기(행동 줄 · 재능 · 반응 자원/카드 · 덱 찾기 · 대상 고르기 · 결속 · 탑승물)가 읽은 능력은 건너뛴다.
PLAYER_ABILITY = re.compile(r'^\[(action|fast|free|reaction)\]((?: ?\[action\])*) ?(.*?): (.+)$')
PLAYER_USES = r'(charge|ammo|suppl(?:y|ies)|secret|offering|evidence|time|durability|lock|whistle|ticket|leyline|key|portent|wish|aether|inspiration|try|tries|depth|growth|truth|bounty|bounties|shell|rations?|study|studies|page|pages|gold|pen|charm|foresight|seal|energy|power)s?'
PLAYER_USE_WORDS = {'charge': '충전', 'ammo': '탄약', 'supply': '보급품', 'supplies': '보급품', 'secret': '비밀', 'offering': '제물', 'evidence': '증거', 'time': '시간',
                    'durability': '내구', 'lock': '자물쇠', 'whistle': '휘슬', 'ticket': '표', 'leyline': '지맥'}


def use_need(count):
    return ['필요 토큰 > 0' if count == '1' else '필요 토큰 >= ' + count, '토큰 -' + count]


PLAYER_COSTS = (
    (re.compile(r'^(?:[Ee]xhaust|exhausts?) (?:THIS|this card|it)$'), lambda found: (['필요 준비됨', '소진'], '소진', False)),
    (re.compile(r'^[Ss]pend (\d+) %s$' % PLAYER_USES), lambda found: (use_need(found.group(1)), PLAYER_USE_WORDS.get(found.group(2), '토큰') + ' ' + found.group(1), False)),
    (re.compile(r'^[Ss]pend (\d+) resources?$'), lambda found: (['필요 자원 ' + found.group(1), '자원 -' + found.group(1)], '자원 ' + found.group(1), False)),
    (re.compile(r'^[Ss]pend (\d+) clues?$'), lambda found: (['필요 단서 ' + found.group(1), '단서 -' + found.group(1)], '단서 ' + found.group(1), False)),
    (re.compile(r'^[Tt]ake (\d+) (damage|horror)$'), lambda found: ([TAKE_WORDS[found.group(2)] + ' +' + found.group(1)], TAKE_WORDS[found.group(2)] + ' ' + found.group(1), False)),
    (re.compile(r'^(?:[Cc]hoose and )?[Dd]iscard (\d+|a|an) cards? from your hand$'),
     lambda found: (['필요 손 ' + parley_count(found.group(1)), '손 ' + parley_count(found.group(1)) + '장 골라 버리기'], '손 ' + parley_count(found.group(1)) + '장 버리기', False)),
    (re.compile(r'^[Dd]iscard (?:THIS|it)(?: from play)?$'), lambda found: (['이 카드 버리기'], '버림', True)),
    (re.compile(r'^(?:[Dd]uring your turn|[Dd]uring your turn only)$'), lambda found: ([], '', False)),
    (re.compile(r'^[Dd]uring a skill test you are performing$'), lambda found: (['필요 내 판정'], '', False)),
    (re.compile(r'^[Tt]ake (\d+) direct (damage|horror)$'), lambda found: ([TAKE_WORDS[found.group(2)] + ' +' + found.group(1)], '직접 ' + TAKE_WORDS[found.group(2)] + ' ' + found.group(1), False)),
    (re.compile(r'^[Dd]eal (\d+) (damage|horror) to (?:THIS|it|her|him)$'), lambda found: (['이 카드 %s +%s' % (TAKE_WORDS[found.group(2)], found.group(1))], '이 카드 %s %s' % (TAKE_WORDS[found.group(2)], found.group(1)), False)),
    (re.compile(r'^[Dd]eal (?:her|him|it) (\d+) (damage|horror)$'), lambda found: (['이 카드 %s +%s' % (TAKE_WORDS[found.group(2)], found.group(1))], '이 카드 %s %s' % (TAKE_WORDS[found.group(2)], found.group(1)), False)),
    (re.compile(r'^[Aa]dd (\d+) \[(bless|curse)\] tokens? to the chaos bag$'), lambda found: (['주머니 +' + found.group(2)] * int(found.group(1)), ('축복 ' if found.group(2) == 'bless' else '저주 ') + found.group(1), False)),
    (re.compile(r'^[Aa]dd (\d+) doom to THIS$'), lambda found: (['이 카드 파멸 +' + found.group(1)], '파멸 ' + found.group(1), False)),
    (re.compile(r'^[Pp]lace (\d+) of your clues on your location$'), lambda found: (['필요 단서 ' + found.group(1), '단서 놓기 ' + found.group(1)], '단서 %s 놓기' % found.group(1), False)),
    (re.compile(r'^[Ii]f there are no clues on your location$'), lambda found: (['필요 내 장소 단서 없음'], '단서 없을 때', False)),
)
PLAYER_SELF = r'(?:THIS|it|this card|this asset)'
PLAYER_TEST = re.compile(r'^Test \[(willpower|intellect|combat|agility)\] \((\d+)\)\. ')
PLAYER_DOES = (
    (re.compile(r'^[Gg]ain (\d+) resources?$'), lambda found: ['자원 +' + found.group(1)]),
    (re.compile(r'^[Dd]raw (\d+) cards?$'), lambda found: ['카드 뽑기 ' + found.group(1)]),
    (re.compile(r'^[Dd]raw (\d+) cards? and gain (\d+) resources?$'), lambda found: ['카드 뽑기 ' + found.group(1), '자원 +' + found.group(2)]),
    (re.compile(r'^[Gg]ain (\d+) resources? and draw (\d+) cards?$'), lambda found: ['자원 +' + found.group(1), '카드 뽑기 ' + found.group(2)]),
    (re.compile(r'^[Dd]iscover (\d+) clues? (?:at|from) your location$'), lambda found: ['단서 발견 ' + found.group(1)]),
    (re.compile(r'^[Hh]eal (\d+) (damage|horror)(?: from yourself)?$'), lambda found: [TAKE_WORDS[found.group(2)] + ' -' + found.group(1)]),
    (re.compile(r'^[Hh]eal (\d+) damage and (\d+) horror(?: from yourself)?$'), lambda found: ['피해 -' + found.group(1), '공포 -' + found.group(2)]),
    (re.compile(r'^[Hh]eal (\d+) (damage|horror) from an investigator at your location$'), lambda found: ['치유 ' + TAKE_WORDS[found.group(2)] + ' ' + found.group(1)]),
    (re.compile(r'^[Hh]eal (\d+) damage or horror from an investigator at your location$'), lambda found: ['치유 피해|공포 ' + found.group(1)]),
    (re.compile(r'^[Dd]eal (\d+) damage to (?:an|that|the attacking|the engaged|the attacked) enemy(?: at your location| engaged with you)?$'), lambda found: ['적 피해 ' + found.group(1)]),
    (re.compile(r'^[Mm]ove to a connecting location$'), lambda found: ['이어진 장소로 이동']),
    (re.compile(r'^(?:[Aa]utomatically )?[Ee]vade (?:an?|that) (?:non-\[\[Elite\]\] )?enemy(?: at your location| engaged with you)?$'), lambda found: ['회피 자동 1']),
    (re.compile(r'^[Yy]ou get \+(\d+) skill value for this (?:skill )?test$'), lambda found: ['필요 내 판정', '판정 보정 +' + found.group(1)]),
    (re.compile(r'^[Yy]ou get \+(\d+) \[(willpower|intellect|combat|agility)\] for this (?:skill )?test$'),
     lambda found: ['필요 판정 ' + SKILL_WORDS[found.group(2)], '판정 보정 +' + found.group(1)]),
    (re.compile(r'^[Aa]dd (\d+) \[(bless|curse)\] tokens? to the chaos bag$'), lambda found: ['주머니 +' + found.group(2)] * int(found.group(1))),
    (re.compile(r'^[Pp]lace (\d+) (?:\w+ )?(?:\(?from the token (?:bank|pool)\)? )?on %s(?:,? as (?:an? )?\w+)?$' % PLAYER_SELF), lambda found: ['토큰 +' + found.group(1)]),
    (re.compile(r'^[Hh]eal (\d+) (damage|horror) from (?:THIS|it|her|him)$'), lambda found: ['이 카드 %s -%s' % (TAKE_WORDS[found.group(2)], found.group(1))]),
    (re.compile(r'^[Cc]ancel that attack$'), lambda found: ['공격 취소']),
    (re.compile(r"^[Cc]ancel that (?:treachery|card)'s revelation effect(?: and discard it)?$"), lambda found: ['폭로 취소']),
    (re.compile(r'^[Rr]eturn %s to your hand$' % PLAYER_SELF), lambda found: ['이 카드 손에 되돌리기']),
    (re.compile(r'^[Yy]ou get \+(\d+) \[\w+\] or \+\1 \[\w+\] for this (?:skill )?test$'), lambda found: ['필요 내 판정', '판정 보정 +' + found.group(1)]),
    (re.compile(r'^[Yy]ou get \+(\d+) \[(willpower|intellect|combat|agility)\] until the end of the phase$'),
     lambda found: ['단계 끝까지 %s +%s' % (SKILL_WORDS[found.group(2)], found.group(1))]),
    (re.compile(r'^[Dd]iscard the top (\d+ )?cards? of your deck$'), lambda found: ['덱 버리기 ' + (found.group(1) or '1').strip()]),
    (re.compile(r'^[Mm]ove (\d+) \w+ from %s to your resource pool(?:,? as (?:a )?resources?)?$' % PLAYER_SELF),
     lambda found: use_need(found.group(1)) + ['자원 +' + found.group(1)]),
    (re.compile(r'^[Rr]eady %s$' % PLAYER_SELF), lambda found: ['준비']),
    (re.compile(r'^[Tt]ake (\d+) (damage|horror)$'), lambda found: [TAKE_WORDS[found.group(2)] + ' +' + found.group(1)]),
    (re.compile(r'^(?:[Yy]ou may )?[Tt]ake an additional action(?: this turn| during your turn)?$'), lambda found: ['행동 +1']),
    (re.compile(r'^[Ss]earch the top (\d+) cards of your deck for .+? and (?:draw it|add it to your hand)$'), lambda found: ['덱 검색 ' + found.group(1)]),
    (re.compile(r'^[Ss]earch your deck for .+? and (?:draw it|add it to your hand)$'), lambda found: ['덱 검색 모두']),
    (re.compile(r'^[Ss]huffle your deck$'), lambda found: []),
    (re.compile(r'^[Dd]iscard %s$' % PLAYER_SELF), lambda found: ['이 카드 버리기']),
    (re.compile(r'^[Dd]raw the top card of the encounter deck$'), lambda found: ['조우 카드 뽑기 1']),
)
PLAYER_LIMIT = re.compile(r' ?\((?:Group limit|Limit|Max) once per (round|turn|game|phase|test|skill test)\.?\)\.?$')
PLAYER_LIMIT_WORDS = {'round': ' (라운드 1회)', 'turn': ' (라운드 1회)', 'game': ' (게임 1회)'}
PLAYER_KIND_NOTES = {'fast': '신속', 'free': '신속', 'reaction': '반응'}
PLAYER_SPLIT = re.compile(r',? and (?=(?:take|place|draw|discard|gain|deal|move|heal|ready|add|discover)\b)')
PLAYER_COST_SPLIT = re.compile(r', and |, | and (?=(?:take|spend|exhaust|discard|choose|deal|add|place)\b)')
PLAYER_HEAD = '단추 능력 — '


def player_cost(head):
    """「때, 대가, 대가」 → (치를 일, 끝에 할 일(이 카드 버리기), 이름 조각들, 남은 글(때 · 못 읽은 대가))."""
    pieces = [piece.strip() for piece in PLAYER_COST_SPLIT.split(head) if piece.strip()]
    pay, last, notes = [], [], []
    while pieces:
        made = next((build(hit) for pattern, build in PLAYER_COSTS for hit in [pattern.match(pieces[-1])] if hit), None)
        if not made:
            break
        pieces.pop()
        (last if made[2] else pay)[:0] = made[0]
        notes[:0] = [made[1]] if made[1] else []
    return pay, last, notes, ', '.join(pieces)


def player_does(sentence):
    out = []
    for part in PLAYER_SPLIT.split(sentence.strip().rstrip('.')):
        part = part.strip().rstrip('.')
        made = next((build(hit) for pattern, build in PLAYER_DOES for hit in [pattern.match(part)] if hit), None)
        if made is None:
            return None
        out += made
    return out


def player_test(test, rest):
    """「Test [x] (n). If you succeed, …. If you fail, ….」 → (판정 일 + 성공하면 · 실패하면 일, 못 읽은 글이 있나)."""
    steps, loose = ['판정 %s %s' % (SKILL_WORDS[test.group(1)], test.group(2))], False
    for sentence in sentences(PARENS.sub('', rest)):
        found = re.match(r'^If you (succeed|fail), (.+)$', sentence)
        made = found and player_does(found.group(2))
        if not made or any(step.startswith('필요 ') for step in made):
            loose = True
            continue
        steps.append(('성공하면 ' if found.group(1) == 'succeed' else '실패하면 ') + ' 그리고 '.join(made))
    return steps, loose


def read_elsewhere(card, line):
    """다른 읽기가 이 능력 줄을 이미 단추 · 행동 줄로 만드나."""
    if ACT_LINE.match(line) or re.search(r': <b>(?:Fight|Investigate|Evade|Parley|Explore|Resign|Engage)\b', line):
        return True
    return bool(talent_lines(card, line) or reaction_lines(card, line) or search_lines(card, line) or target_lines(card, line)[0] or asset_extra_lines(card, line)
                or vehicle_lines(card, line) or investigator_lines(card, line))


def player_button_lines(card, text):
    if card.get('type_code') != 'asset' or any(line.startswith(('단추 ', '행동 ')) for line in manual_card_lines(card['code'])):
        return []
    out = []
    for line in own_name(card, text).split('\n'):
        raw, line = line.strip(), re.sub(r'</?[bi]>', '', line.strip())
        found = PLAYER_ABILITY.match(line)
        if not found or read_elsewhere(card, raw.replace('THIS', card.get('name_en') or 'THIS')):
            continue
        kind, more, head, body = found.groups()
        if kind == 'action' and card.get('encounter_code'):
            continue
        actions = (1 if kind == 'action' else 0) + more.count('[action]')
        limit = PLAYER_LIMIT.search(body)
        body = body[:limit.start()] if limit else body
        pay, last, notes, rest = player_cost(head)
        when = reaction_when(rest) if kind == 'reaction' else []
        steps, tell = [], bool(re.search(r'\binstead\b', body))
        test = PLAYER_TEST.match(body)
        if test:
            made, loose_test = player_test(test, body[test.end():])
            steps, tell = made, tell or loose_test
        for sentence in [] if test else sentences(PARENS.sub('', body)):
            made = player_does(sentence)
            if made is None:
                tell = True
                break
            steps += made
        if not [step for step in steps if not step.startswith('필요 ')]:
            continue
        loose = rest and not when
        tags = notes + ([PLAYER_KIND_NOTES[kind]] if kind in PLAYER_KIND_NOTES else []) + (['행동 %d' % actions] if actions else [])
        tags += ['때 · 조건은 카드 글'] if loose else []
        tags += [{'phase': '단계 1회', 'test': '판정 1회', 'skill test': '판정 1회'}[limit.group(1)]] if limit and limit.group(1) not in PLAYER_LIMIT_WORDS else []
        after = ['알림 「%s」의 나머지 글은 카드대로 해 주세요' % (card.get('name') or '')] if tell else []
        named = [step for step in steps if not step.startswith(('필요 ', '토큰 -'))]
        label = parley_label(named or [step for step in steps if not step.startswith('필요 ')])
        once = PLAYER_LIMIT_WORDS.get(limit.group(1), '') if limit else ''
        skilled = [step[len('필요 판정 '):] for step in steps if step.startswith('필요 판정 ')]
        boost = [step[len('판정 보정 '):] for step in steps if step.startswith('판정 보정 ')]
        label = skilled[0] + ' ' + boost[0] if skilled and boost else label
        does = when + pay + (['행동 -%d' % actions] if actions else []) + steps + after + last
        out.append('%s%s (%s)%s: %s' % (PLAYER_HEAD, label, ' · '.join(tags), once, '; '.join(does)))
    names = [line.split(': ', 1)[0] for line in out]
    return [line if names.count(name) == 1 else line.replace(name, name + ' ' + '①②③④⑤'[names[:index].count(name)], 1) for index, (line, name) in enumerate(zip(out, names))]


# 12-17 07:59: 먹잇감(105장) — 같은 장소에 조사자가 여럿일 때 교전할 사람. 수로 견주는 꼴만(가장 높은/낮은 능력 · 많은/적은 단서 · 손 · 남은 체력/정신력 · 피해 · 공포).
PREY_SKILL = re.compile(r'^(?:<b>)?Prey(?:</b>)? - (Highest|Lowest) \[(willpower|intellect|combat|agility)\]\.$')
PREY_COUNT = re.compile(r'^(?:<b>)?Prey(?:</b>)? - (Most|Fewest|Least|Lowest) (clues|cards in hand|remaining health|remaining sanity|damage|horror)\.$')
PREY_WORDS = {'clues': '단서', 'cards in hand': '손 카드', 'remaining health': '남은 체력', 'remaining sanity': '남은 정신력', 'damage': '피해', 'horror': '공포'}


def prey_lines(card, text):
    if card.get('type_code') != 'enemy':
        return []
    for part in (piece for line in text.split('\n') for piece in sentences(line)):
        skill, count = PREY_SKILL.match(part), PREY_COUNT.match(part)
        if skill:
            return ['먹잇감: 가장 {} {}'.format('높은' if skill.group(1) == 'Highest' else '낮은', SKILL_WORDS[skill.group(2)])]
        if count:
            return ['먹잇감: 가장 {} {}'.format('많은' if count.group(1) == 'Most' else '적은', PREY_WORDS[count.group(2)])]
    return []


def lines_from_text(card):
    text = english_text(card)
    out, conditional, by_hand = [], False, False
    for line in text.split('\n'):
        out += stat_lines(line)
        if line == EXTRA_ACTION:
            out.append('행동: +1')
        if line == NEGATIVE_ICONS:
            out.append('아이콘 빼기')
        start = START_RESOURCES.match(line)
        if start:
            out.append('시작 자원: %s%s' % ('-' if start.group(2) == 'fewer' else '+', start.group(1)))
        shroud = next((found for found in (pattern.match(line) for pattern in ATTACH_SHROUD) if found), None)
        if shroud:
            out.append('부착된 장소 장막값: +' + shroud.group(1))
        made = act_line(line)
        if made:
            out.append(made[0])
            conditional = conditional or made[1]
            by_hand = by_hand or made[2]
    out += attach_lines(card, text)
    out += enemy_mod_lines(card, text)
    out += place_test_lines(card, text)
    out += place_button_lines(card, text)
    out += parley_lines(card, text, out)
    out += prey_lines(card, text)
    out += player_button_lines(card, text)
    out += place_forced_lines(card, text)
    out += [line for line in reveal_put_lines(card, text) if line not in out]
    out += thread_forced_lines(card, text)
    out += guard_lines(card, text)
    out += vehicle_lines(card, text)
    out += asset_extra_lines(card, text)
    out += treachery_action_lines(card, text)
    out += flip_defeat_lines(card, text)
    out += story_lines(card, text)
    out += keyword_lines(card, text)
    out += enemy_spawn_lines(card, text)
    out += spawn_by_hand(card, text, out)
    out += per_investigator_lines(card, text)
    out += mob_keyword_lines(card, text)
    out += talent_lines(card, text)
    out += reaction_lines(card, text)
    out += search_lines(card, text)
    out += investigator_lines(card, text)
    out += elder_lines(card, text)
    out += replenish_lines(text)
    out += objective_lines(card, text)
    out += event_test_lines(card, text)
    out += auto_evade_lines(card, text)
    targeted, loose = target_lines(card, text)
    out += targeted
    conditional = conditional or loose
    for kind, head, table in (('skill', '올리면: ', COMMIT_SENTENCES), ('event', '내면: ', PLAY_SENTENCES)):
        made, loose = whole_text_line(card, text, kind, head, table)
        out += made
        conditional = conditional or loose
    out += [] if any(line.startswith('내면: ') for line in out) else event_partial_lines(card, text)
    out += flip_lines(card)
    out += flip_choice_lines(card)
    out += flip_branch_lines(card)
    out += flip_give_lines(card)
    out += find_lines(card)
    if card.get('type_code') == 'treachery':
        reveal = reveal_line(own_name(card, text))
        if reveal:
            out.append(reveal)
        elif card.get('faction_code') == 'mythos' and if_reveal_line(card, own_name(card, text)):
            out.append(if_reveal_line(card, own_name(card, text)))
        elif card.get('faction_code') == 'mythos' and test_or_line(own_name(card, text)):
            out.append(test_or_line(own_name(card, text)))
        elif card.get('faction_code') == 'mythos' and surge_head_line(own_name(card, text)):
            out.append(surge_head_line(own_name(card, text)))
        elif card.get('faction_code') == 'mythos' and reveal_head_lines(own_name(card, text)):
            out += reveal_head_lines(own_name(card, text))
        elif card.get('faction_code') == 'mythos':
            out += choice_line(own_name(card, text))
        out += forced_lines(own_name(card, text))
        out = [line for line in out if not line.startswith('강제 조사 시작: ')]
    elif card.get('type_code') == 'enemy' or (card.get('type_code') in ('location', 'asset', 'story') and card.get('encounter_code')):
        # 12-19 「계속」: 플레이어 덱의 약점 적(형체 없는 세포 덩어리 …)도 판의 적.
        enemy = card.get('type_code') == 'enemy'
        out += [line for line in forced_lines(own_name(card, text), board=enemy or card.get('type_code') == 'location', enemy=enemy) if not line.startswith('강제 조사 시작: ')]
    elif card.get('type_code') in ('agenda', 'act'):
        # 12-19 「계속」: 주요사건 · 목적의 「차례를 끝낼 때」(그 차례의 조사자에게 — 인스머스 「완전 범람한 곳이면」).
        out += [line for line in forced_lines(own_name(card, text)) if line.startswith('강제 차례 끝: ')]
    elif card.get('type_code') in ('asset', 'event', 'skill'):
        # 플레이어 카드의 「라운드 끝에 버린다」(콜트 주머니 권총 · 미끼 — 붙은 동안), 12-19 차례 끝 · 손에 든 채 차례 끝.
        out += [line for line in forced_lines(own_name(card, text)) if line.startswith(PLAYER_FORCED)]
    if conditional:
        out.append(BONUS_NOTE)
    if by_hand and EVENT_NOTE not in out:
        out.append(EVENT_NOTE)
    return out


# 12-19 「계속」: 플레이어 자산 · 사건 · 기술의 강제 때 — 플레이 영역은 판 전체 강제(boardForced) · 조사 단계 시작(seatPhaseForced)이 돈다.
PLAYER_FORCED = tuple('강제 ' + when + ': ' for when in ('라운드 끝', '차례 끝', '손 차례 끝', '신화 끝', '적 시작', '적 끝', '조사 시작'))


# 만든 줄의 종류 → 이미 있으면 건너뛰는 머리말
TEXT_KINDS = (('이야기: ',), ('쓰러지면 뒤집기',), ('쓰러지면 알림: ',), ('적 피해 막기: ',), ('쓰러뜨린 특성 적 경보',), ('토큰 X ',), ('광차',), ('바다 이동 행동',), ('판 연결: ',), ('신화 조우 없음',), ('판에 들어옴',), ('범람 최대 ',), ('시작 손에 있으면 내기',), ('탑승물',), ('장막',), ('연결: ',), ('표시: ',), ('밑 카드 뽑기',), ('대신 받기: ',), ('넘길 때 파멸 이어 가기',), ('넘기면 갈림: ',), ('숨막힘: ',), ('들어오면: ',), ('공개하면: ',), ('적 보정',), ('장소 판정: ',), ('먹잇감: ',), ('무리: ',), ('은폐: ',), ('순찰: ',), ('체력 조사자마다: ',), ('파멸 한도 조사자마다: ',), ('출현 고르기: ',), ('출현 파멸: ',), ('출현 단서: ',), ('목표: ',), ('찾기: ', '찾기 뒷면: '), ('시작 자원: ',), ('부착: ',), ('아이콘 빼기',), ('넘기면 맡기기: ',), ('넘기면 고르기: ',), ('폭로 고르기: ',), ('강제 ',), ('넘기면: ',), ('부착된 장소 장막값: ',), ('능력치: ',), ('행동: ',), ('행동 ',), ('폭로: ', REVEAL_REST), ('참고: 조건이 붙은',), ('키워드: ',), ('출현: ',), ('출현 특성: ',), ('올리면: ',), ('내면: ',), ('단추 교섭 — ', '단추 판정 — ', '단추 능력 — '), ('단추 ',), ('참고: 판정을 연',))


# 12-14 망령 「조우카드 자동화 해볼법한건 시도해」: 재앙의 강제 효과 가운데 꼴이 정해진 것 — 라운드 · 차례 끝에 버리기, 차례 끝 판정(성공하면 버리기 ·
# 실패하면 받기), 부착된 장소를 조사하면 버리기, 라운드 끝에 부착된 장소의 조사자가 받기(글에서 세어 40장쯤). 문장이 하나라도 안 읽히면 만들지 않는다.
FORCED_LINE = re.compile(r'^<b>Forced</b> - ([^:]+): (.+)$')
FORCED_WHEN = {
    'At the end of the round': '라운드 끝',
    'When the round ends': '라운드 끝',
    'At the end of your turn': '차례 끝',
    'When your turn ends': '차례 끝',
    'After attached location is successfully investigated': '조사 성공 뒤',
    # 12-19 망령 「강제 「라운드 · 단계 끝 / 들어오면 판정」 약 120장」: 단계 끝 · 시작(판 전체 — room/state 0785_board_forced.js boardForced).
    'At the end of the enemy phase': '적 끝',
    'When the enemy phase ends': '적 끝',
    'At the start of the enemy phase': '적 시작',
    'At the beginning of the enemy phase': '적 시작',
    'When the enemy phase begins': '적 시작',
    'At the end of the mythos phase': '신화 끝',
    'When the mythos phase ends': '신화 끝',
    'At the end of the investigation phase': '조사 끝',
    'When the investigation phase ends': '조사 끝',
    'After the enemy phase begins': '적 시작',
    'While attached, at the end of the round': '라운드 끝',
    # 12-19 「계속」: 손에 든 채 차례를 끝내면(양자 역설 · 무모함 · 깊은 곳의 꿈 · 헴록의 저주).
    'If THIS is in your hand at the end of your turn': '손 차례 끝',
    'At the end of your turn, if THIS is in your hand': '손 차례 끝',
    # 조사 단계 시작은 조사자의 플레이 영역 카드만 돈다(seatPhaseForced) — 플레이어 카드에만 남긴다(lines_from_text).
    'When the investigation phase begins': '조사 시작',
    'At the start of the investigation phase': '조사 시작',
    'At the beginning of the investigation phase': '조사 시작',
}
# 12-20 망령 「계속 해」(적 강제 384장): 그 적에게 일어난 일의 때 — 조사자(쓰러뜨린 · 교전한 · 공격받은 · 회피한 사람)가 있어 조사자 일도 읽는다.
ENEMY_WHEN = {
    'When THIS is defeated': '쓰러뜨리면',
    'After THIS is defeated': '쓰러뜨리면',
    'When you defeat THIS': '쓰러뜨리면',
    'After you defeat THIS': '쓰러뜨리면',
    'After THIS engages you': '교전하면',
    # 「After THIS enters play: Place n doom on it.」는 「출현 파멸: n」이 이미 한다 — 출현 뒤는 읽지 않는다.
    'When THIS attacks': '공격할 때',
    'When THIS attacks you': '공격할 때',
    'After THIS attacks': '공격 뒤',
    'After THIS attacks you': '공격 뒤',
    'After you evade THIS': '회피당하면',
    'After THIS is evaded': '회피당하면',
}
ENEMY_SEAT_WHEN = ('쓰러뜨리면', '교전하면', '공격할 때', '공격 뒤', '회피당하면')
# 때 뒤의 조건(「…, if THIS is ready」) → 첫 일 「조건 …」(안 맞으면 뒤의 일을 하지 않는다).
FORCED_IF = (
    (re.compile(r'^(?:THIS|this enemy|it|he|she) is ready$'), '이 적 준비됨'),
    (re.compile(r'^there is at least 1 investigator (?:at|in) (?:THIS|this location|the THIS)$'), '여기 조사자 있음'),
    (re.compile(r"^there are no investigators at (?:THIS's location|THIS|this location)$"), '여기 조사자 없음'),
    (re.compile(r'^there are no clues on (?:THIS|this location)$'), '여기 단서 없음'),
    (re.compile(r'^there are clues on (?:THIS|this location)$'), '여기 단서 있음'),
    # 「Sinister Aspirant (A)」처럼 이름 뒤에 덧붙은 판은 글의 이름이 THIS 로 바뀌지 않는다 — 판의 적 자신 이야기다.
    (re.compile(r"^[A-Z][\w' .-]+ is ready$"), '이 적 준비됨'),
    (re.compile(r'^you are at a fully flooded location$'), '내 장소 완전 범람'),
    (re.compile(r'^THIS is at an? \[\[([\w ]+)\]\] location$'), lambda found: '여기 특성 ' + found.group(1)),
    (re.compile(r'^you have no cards in (?:your )?hand$'), '손 없음'),
)
# 조사자가 없는 때(판의 장소 · 적 · 붙은 카드)에도 할 수 있는 일 — 장소 · 적의 강제는 이것만 읽는다.
BOARD_ONLY = ('이 카드', '이 적', '이 장소', '부착된 장소의', '조건 ', '주머니 ', '여기 조사자마다', '모든 적', '결정 조사자마다', '결정 같은 장소 조사자마다', '조우 덱 위 버리기')
FORCED_SENTENCES = (
    (re.compile(r'^Discard THIS(?: from play)?\.$'), lambda found: ['이 카드 버리기']),
    (re.compile(r'^Discard 1 copy of THIS from play\. \(Max once per round\.\)$'), lambda found: ['한 장만 버리기']),
    (re.compile(r'^Test \[(\w+)\] \((\d+)\)\.$'), lambda found: ['판정 ' + SKILL_WORDS[found.group(1)] + ' ' + found.group(2)]),
    (re.compile(r'^If you succeed, discard THIS\.?$'), lambda found: ['성공하면 이 카드 버리기']),
    (re.compile(r'^If you fail, take (\d) (damage|horror)\.$'), lambda found: ['실패하면 ' + TAKE_WORDS[found.group(2)] + ' +' + found.group(1)]),
    (re.compile(r'^Each investigator at attached location takes (\d) (damage|horror)\.$'),
     lambda found: ['부착된 장소의 조사자마다 ' + TAKE_WORDS[found.group(2)] + ' +' + found.group(1)]),
    (re.compile(r'^(?:Then, )?[Dd]iscard THIS(?: from play)?\.$'), lambda found: ['이 카드 버리기']),
    (re.compile(r'^Take (\d) (?:direct )?(damage|horror)\.$'), lambda found: [TAKE_WORDS[found.group(2)] + ' +' + found.group(1)]),
    (re.compile(r'^Take (\d) (?:direct )?damage and (\d) (?:direct )?horror\.$'), lambda found: ['피해 +' + found.group(1), '공포 +' + found.group(2)]),
    (re.compile(r'^Place (\d) doom on (?:it|THIS|her|him|this location|this enemy)\.$'), lambda found: ['이 카드 파멸 +' + found.group(1)]),
    (re.compile(r"^(?:Each investigator at (?:THIS's location|this location|its location|THIS|the THIS|his location|her location)|Each investigator in (?:the )?THIS) takes (\d) (?:direct )?(damage|horror)\.$"),
     lambda found: ['이 카드 장소의 조사자마다 ' + TAKE_WORDS[found.group(2)] + ' +' + found.group(1)]),
    (re.compile(r"^Deal (\d) (?:direct )?(damage|horror) to each investigator at (?:THIS's location|this location|its location|THIS)\.$"),
     lambda found: ['이 카드 장소의 조사자마다 ' + TAKE_WORDS[found.group(2)] + ' +' + found.group(1)]),
    (re.compile(r'^Ready (?:THIS|it|him|her)\.$'), lambda found: ['이 적 준비']),
    (re.compile(r'^Exhaust (?:THIS|it|him|her)\.$'), lambda found: ['이 적 소진']),
    (re.compile(r'^Heal (\d) damage from (?:THIS|it|him|her)\.$'), lambda found: ['이 적 피해 -' + found.group(1)]),
    (re.compile(r'^Raise your alarm level by (\d)\.$'), lambda found: ['경보 +' + found.group(1)]),
    # 12-19 「계속」(남은 강제): 손에서 드러내기 · 이 카드 장소(와 이어진 곳)의 조사자마다 · 모든 적 치유 · 장소 범람 · 저주 토큰 · 둘 중 하나.
    (re.compile(r'^Reveal it and take (\d) (damage|horror)\.$'), lambda found: [TAKE_WORDS[found.group(2)] + ' +' + found.group(1)]),
    (re.compile(r'^Reveal it and lose (\d) resources?\.$'), lambda found: ['자원 -' + found.group(1)]),
    (re.compile(r'^Discard (\d) cards? at random from your hand\.$'), lambda found: ['손 무작위 버리기 ' + found.group(1)]),
    (re.compile(r'^Take (\d) damage, (\d) horror, and discard (\d) cards? at random from your hand\.$'),
     lambda found: ['피해 +' + found.group(1), '공포 +' + found.group(2), '손 무작위 버리기 ' + found.group(3)]),
    (re.compile(r'^Add (\d) \[(curse|bless)\] tokens? to the chaos bag\.$'), lambda found: ['주머니 +' + found.group(2)] * int(found.group(1))),
    (re.compile(r'^Heal (\d) damage from each enemy in play\.$'), lambda found: ['모든 적 피해 -' + found.group(1)]),
    (re.compile(r'^Add (\d) doom to THIS\.$'), lambda found: ['이 카드 파멸 +' + found.group(1)]),
    (re.compile(r'^Increase the flood level of its location\.$'), lambda found: ['이 카드 장소 범람 올리기']),
    (re.compile(r"^Each investigator at THIS's location (?:or a|and each) connecting location takes (\d) (?:direct )?(damage|horror)\.$"),
     lambda found: ['여기 조사자마다 이어진 곳까지: ' + TAKE_WORDS[found.group(2)] + ' +' + found.group(1)]),
    (re.compile(r"^Each investigator at THIS's location or a connecting location discards (\d) random cards? from their hand\.$"),
     lambda found: ['여기 조사자마다 이어진 곳까지: 손 무작위 버리기 ' + found.group(1)]),
    (re.compile(r"^Each investigator at THIS's location discards (\d) cards? from the top of (?:his or her|their) deck\.$"),
     lambda found: ['여기 조사자마다: 덱 버리기 ' + found.group(1)]),
    (re.compile(r'^Each investigator must either take (\d) damage or (\d) horror\.$'),
     lambda found: ['결정 조사자마다: 피해 +' + found.group(1) + ' | 공포 +' + found.group(2)]),
    (re.compile(r'^Each investigator at attached location raises their alarm level by (\d)\.$'), lambda found: ['이 카드 장소의 조사자마다 경보 +' + found.group(1)]),
    (re.compile(r'^Each enemy at THIS heals (\d) damage\.$'), lambda found: ['이 장소 적마다 피해 -' + found.group(1)]),
    (re.compile(r'^Remove (\d) resources? from THIS\.$'), lambda found: ['이 카드 자원 -' + found.group(1)]),
    (re.compile(r'^For each point you fail by, take 1 (damage|horror)\.$'), lambda found: ['실패하면 모자란 만큼 ' + TAKE_WORDS[found.group(1)]]),
    (re.compile(r'^Take 1 (damage|horror) for each point you fail by\.$'), lambda found: ['실패하면 모자란 만큼 ' + TAKE_WORDS[found.group(1)]]),
    (re.compile(r'^If you fail, take (\d) (?:direct )?(damage|horror) and discard (\d) cards? at random from your hand\.$'),
     lambda found: ['실패하면 ' + TAKE_WORDS[found.group(2)] + ' +' + found.group(1), '실패하면 손 무작위 버리기 ' + found.group(3)]),
    (re.compile(r'^If you fail, take (\d) damage and (\d) horror\.$'), lambda found: ['실패하면 피해 +' + found.group(1), '실패하면 공포 +' + found.group(2)]),
    (re.compile(r'^You must either (?:pay|spend) (\d) resources? or discard THIS\.$'), lambda found: ['결정: 자원 -' + found.group(1) + ' | 이 카드 버리기']),
    (re.compile(r'^You must either (.+?),? or (.+)\.$'), lambda found: place_choice(found)),
    (re.compile(r'^Add clues to (?:THIS|it|this location) until it has (\d)( \[per_investigator\]| clues per investigator)?(?: clues)? on it\.$'),
     lambda found: ['이 장소 단서 채우기 ' + found.group(1) + ('인원' if found.group(2) else '')]),
    (re.compile(r'^Add clues to THIS until there are (\d) clues on it\.$'), lambda found: ['이 장소 단서 채우기 ' + found.group(1)]),
    (re.compile(r'^Place clues (?:<i>\(from the token pool\)</i> )?on (?:THIS|this location),? up to its clue value\.$'), lambda found: ['이 장소 단서 채우기 값']),
    (re.compile(r"^Place (\d) doom on THIS's location\.$"), lambda found: ['이 카드 장소 파멸 +' + found.group(1)]),
    (re.compile(r'^Place (\d) resources? on THIS(?:, as [a-z]+)?\.$'), lambda found: ['이 카드 자원 +' + found.group(1)]),
    (re.compile(r'^Add (\d) \[(curse|bless)\] tokens? to the chaos bag\.$'), lambda found: ['주머니 +' + found.group(2)] * int(found.group(1))),
    # 12-19 「계속」(강제 2차): 조우 덱 맨 위 버리기 · 이 장소 조사자마다 결정 · 붙은 장소가 비면 버리기.
    (re.compile(r'^Discard the top (?:card|(\d) cards) of the encounter deck\.$'), lambda found: ['조우 덱 위 버리기 ' + (found.group(1) or '1')]),
    (re.compile(r'^Each investigator at THIS must either take (\d) damage or (\d) horror\.$'),
     lambda found: ['결정 같은 장소 조사자마다: 피해 +' + found.group(1) + ' | 공포 +' + found.group(2)]),
    (re.compile(r'^If there are no investigators at (?:the )?attached location, discard THIS\.$'), lambda found: ['조건 여기 조사자 없음', '이 카드 버리기']),
    # 12-20 「계속 해」(적 강제 — 쓰러뜨리면 · 교전하면 · 공격 뒤 · 회피당하면의 「당신」 일).
    (re.compile(r'^Lose (\d) resources?\.$'), lambda found: ['자원 -' + found.group(1)]),
    (re.compile(r'^Lose (\d) actions?\.$'), lambda found: ['행동 -' + found.group(1)]),
    (re.compile(r'^Discard the top (?:card|(\d) cards) of your deck\.$'), lambda found: ['덱 버리기 ' + (found.group(1) or '1')]),
    (re.compile(r'^Discard (\d) random cards? from your hand\.$'), lambda found: ['손 무작위 버리기 ' + found.group(1)]),
    (re.compile(r'^Choose and discard (\d) cards? from your hand\.$'), lambda found: ['손 ' + found.group(1) + '장 골라 버리기']),
    (re.compile(r'^Draw the top card of the encounter deck\.$'), lambda found: ['조우 카드 뽑기 1']),
    (re.compile(r'^Place (\d) doom on the (?:current )?agenda\.$'), lambda found: ['파멸 +' + found.group(1)]),
    (re.compile(r'^Add (?:THIS|it|him|her) to the victory display\.$'), lambda found: ['이 카드 승점 더미로']),
    (re.compile(r'^Discard (?:it|him|her)\.$'), lambda found: ['이 카드 버리기']),
    (re.compile(r'^Take (\d) damage and deal (\d) damage to THIS\.$'), lambda found: ['피해 +' + found.group(1), '이 적 피해 ' + found.group(2)]),
    (re.compile(r'^Move (\d) of your clues to (?:THIS|it|him|her)\.$'), lambda found: ['이 카드에 내 단서 ' + found.group(1)]),
    (re.compile(r'^Resolve each haunted ability on your location\.$'), lambda found: ['유령 처리']),
    (re.compile(r'^(\d) civilians? at your location (?:is|are) slain\.$'), lambda found: ['민간인 희생 ' + found.group(1)]),
)
# 「if there are fewer than N clues (per investigator) on THIS」 → 채우기와 같은 일이라 조건 없이 읽는다.
FORCED_FILL_IF = re.compile(r'^(.+?), if there are fewer than \d+ clues(?: per investigator)? on (?:THIS|it|this location)$')


def forced_when(head, enemy=False):
    """「At the end of the round, if …」 → (때, 조건 줄 목록) · 모르면 (None, None). enemy = 적 카드(ENEMY_WHEN 도 읽는다)."""
    whens = dict(FORCED_WHEN, **ENEMY_WHEN) if enemy else FORCED_WHEN
    head = head.replace('this enemy', 'THIS')
    fill = FORCED_FILL_IF.match(head)
    if fill and fill.group(1) in whens:
        return whens[fill.group(1)], []
    if head in whens:
        return whens[head], []
    found = re.match(r'^(.+?), if (.+)$', head)
    if not found or found.group(1) not in whens:
        return None, None
    cond = next(((word(hit) if callable(word) else word) for pattern, word in FORCED_IF for hit in [pattern.match(found.group(2))] if hit), None)
    return (whens[found.group(1)], ['조건 ' + cond]) if cond else (None, None)


def forced_lines(text, board=False, enemy=False):
    """board = 판의 장소 · 적(조사자 없이 도는 강제) — 조사자 일(받기 · 판정)은 읽지 않는다. 적에게 일어난 일의 때(ENEMY_SEAT_WHEN)는 그 조사자가 있어 읽는다."""
    out = []
    for line in text.split('\n'):
        found = FORCED_LINE.match(line)
        when, cond = forced_when(found.group(1), enemy) if found else (None, None)
        parts = when and read_sentences(sentences(found.group(2)), FORCED_SENTENCES)
        tested = parts and any(part.startswith('판정 ') for part in parts)
        if board and parts and when not in ENEMY_SEAT_WHEN and not all(part.startswith(BOARD_ONLY) for part in parts):
            continue
        if board and when == '차례 끝':
            continue
        if parts and (not tested or len(parts) > 1):
            out.append('강제 ' + when + ': ' + '; '.join(cond + parts))
    return out


# 12-17 08:19 망령 「자동화 할만한건 하자」: 장소의 강제 효과 — 들어오면 · 차례 끝(여기) · 조사 실패 · 공개하면(범람 · 열쇠 · 따로 둔 장소).
PLACE_FORCED = (
    (re.compile(r'^<b>Forced</b> - After you (?:move into|enter) (?:the )?(?:THIS|this location): (.+)$'), '들어오면: '),
    (re.compile(r'^<b>Forced</b> - (?:At the end of your turn, if you are (?:in|at) (?:the )?THIS|After you end your turn at THIS): (.+)$'), '강제 차례 끝 여기: '),
    (re.compile(r'^<b>Forced</b> - After you fail a skill test while investigating (?:THIS|this location): (.+)$'), '강제 조사 실패: '),
    (re.compile(r'^<b>Forced</b> - After you discover the last remaining clue on (?:THIS|this location): (.+)$'), '강제 마지막 단서: '),
)
PLACE_EFFECTS = (
    (re.compile(r'^Draw the top card of the encounter deck\.$'), lambda found: ['조우 카드 뽑기 1']),
    (re.compile(r'^Discard the top card of your deck\.$'), lambda found: ['덱 버리기 1']),
    (re.compile(r'^Draw the top (\d) cards of the encounter deck\.$'), lambda found: ['조우 카드 뽑기 ' + found.group(1)]),
    (re.compile(r'^Lose (\d) actions?\.$'), lambda found: ['행동 -' + found.group(1)]),
    (re.compile(r'^Lose (\d) resources?\.$'), lambda found: ['자원 -' + found.group(1)]),
    (re.compile(r'^Take (\d) (damage|horror)\.$'), lambda found: [TAKE_WORDS[found.group(2)] + ' +' + found.group(1)]),
    (re.compile(r'^Discard (\d) cards? from your hand at random\.$'), lambda found: ['손 무작위 버리기 ' + found.group(1)]),
    (re.compile(r'^Discard the top card of your deck\.$'), lambda found: ['덱 버리기 1']),
    (re.compile(r'^Increase its flood level\.$'), lambda found: ['범람 올리기']),
    (re.compile(r'^Test \[(\w+)\] \((\d+)\)\.$'), lambda found: ['판정 ' + SKILL_WORDS[found.group(1)] + ' ' + found.group(2)]),
    (re.compile(r'^If you fail, take (\d) (damage|horror)\.$'), lambda found: ['실패하면 ' + TAKE_WORDS[found.group(2)] + ' +' + found.group(1)]),
    (re.compile(r'^If you fail, take (\d) damage and (\d) horror\.$'), lambda found: ['실패하면 피해 +' + found.group(1), '실패하면 공포 +' + found.group(2)]),
    # 12-19: 들어오면 받는 판정의 「모자란 만큼」 · 「둘 중 하나」(결정 — 못 읽은 쪽은 손으로, 둘 다 못 읽으면 만들지 않는다).
    (re.compile(r'^(?:Take 1 (damage|horror) for each point you fail by|For each point you fail by, take 1 (damage|horror))\.$'),
     lambda found: ['실패하면 모자란 만큼 ' + TAKE_WORDS[found.group(1) or found.group(2)]]),
    (re.compile(r'^You must either (.+?),? or (.+)\.$'), lambda found: place_choice(found)),
)


def place_choice(found):
    made = [option_line(found.group(1)), option_line(found.group(2))]
    return None if all(option == '손으로' for option in made) else ['결정: ' + ' | '.join(option.replace('; ', ' 그리고 ') for option in made)]


PLACE_REVEAL = re.compile(r'^<b>Forced</b> - (?:After|When) (?:you reveal THIS|THIS is revealed|this location is revealed|you reveal this location|the THIS is revealed): (.+)$')


def place_reveal_steps(card, parts):
    out = []
    for part in parts:
        aside = re.match(r'^Put the set-aside (.+?) into play\.$', part)
        key = re.match(r'^Place the set-aside (\w+) key on (?:it|THIS)\.$', part)
        if part == 'Increase its flood level.':
            out.append('장소 범람 여기 올리기')
        elif part == 'It becomes fully flooded.':
            out.append('장소 범람 여기 완전')
        elif re.match(r'^Randomly choose 1 of the set-aside facedown keys and place it on (?:it|THIS|this location) without looking at it\.$', part):
            out.append('열쇠 놓기 숨김 @ 여기')
        elif key:
            out.append('열쇠 놓기 ' + KEY_COLORS.get(key.group(1).lower(), key.group(1)) + ' @ 여기')
        elif aside and place_codes(card, aside.group(1)):
            out.append('장소 이어 놓기 ' + place_codes(card, aside.group(1)))
        else:
            return None
    return out


KEY_COLORS = {'purple': '보라', 'white': '하양', 'black': '검정', 'red': '빨강', 'blue': '파랑', 'green': '초록', 'yellow': '노랑'}


def place_forced_lines(card, text):
    if card.get('type_code') != 'location':
        return []
    out = []
    for line in own_name(card, text).split('\n'):
        for pattern, head in PLACE_FORCED:
            found = pattern.match(line)
            parts = found and read_sentences(sentences(found.group(1)), PLACE_EFFECTS)
            if parts:
                out.append(head + '; '.join(parts))
        bare = re.sub(r'<[^>]+>', '', line).strip()
        if bare == '<b>Revelation</b> - Put THIS into play.' or bare == 'Revelation - Put THIS into play.':
            out.append('판에 들어옴')
        if bare == 'THIS cannot be fully flooded.':
            out.append('범람 최대 1')
        if bare == 'THIS cannot be flooded.':
            out.append('범람 최대 0')
        link = {
            'THIS is connected to the locations above and below it.': '위아래',
            'THIS is connected to the location to the left of it.': '왼쪽',
            'THIS is connected to the location to the right of it.': '오른쪽',
            'THIS is connected to the locations to its left and right.': '좌우',
            'THIS is connected to each copy of THIS.': '같은 이름',
        }.get(bare)
        trait_link = re.match(r'^THIS is connected to each other \[\[(\w+)\]\] location\.$', bare)
        if link == '좌우':
            out.append('연결: 좌우')
        elif link:
            out.append('연결: ' + link)
        elif trait_link:
            out.append('연결: 특성 ' + trait_link.group(1))
        if bare == 'Veiled.':
            out.append('장막')
        if bare == 'THIS is connected to the locations to the left and right of it.':
            out.append('연결: 좌우')
        tag = re.match(r'^(?:.*\. )?(Shelter|Road) (\d+)\.$', bare)
        toll = re.match(r'^Forced - When a vehicle leaves this location: Investigators at this location, as a group, must spend (\d) clues? for each investigator in that vehicle\. (.+)$', bare)
        if toll:
            rest = toll.group(2)
            hurt = re.match(r'^For each clue they could not spend, an investigator in that vehicle takes (\d) (damage|horror)\.', rest)
            dig = re.search(r'discard cards from the top of the encounter deck until a \[\[Vehicle\]\] enemy is discarded and spawn that enemy at THIS', rest)
            if hurt:
                out.append('탑승물 떠날 때: 단서 %s 사람마다; 모자라면 %s %s 나눠' % (toll.group(1), TAKE_WORDS[hurt.group(2)], hurt.group(1)))
            elif dig:
                out.append('탑승물 떠날 때: 단서 %s 사람마다; 모자라면 조우 덱 버려 적 찾기 Vehicle 1 @ %s' % (toll.group(1), card['code']))
            elif 'tests [willpower] (X) or [agility] (X)' in rest:
                out.append('탑승물 떠날 때: 단서 %s 사람마다; 모자라면 판정' % toll.group(1))
        if tag:
            out.append('표시: ' + {'Shelter': '대피소', 'Road': '길'}[tag.group(1)] + ' ' + tag.group(2))
            if tag.group(1) == 'Road':
                out.append('연결: 앞뒤 열')
        if re.match(r'^\[fast\] If there are no clues here: Draw the encounter card underneath THIS\.', re.sub(r'<[^>]+>', '', line)):
            out.append('밑 카드 뽑기')
        reveal = PLACE_REVEAL.match(line)
        steps = reveal and place_reveal_steps(card, sentences(reveal.group(1)))
        if steps:
            out.append('공개하면: ' + '; '.join(steps))
    return out


# 12-17 09:27 망령 「다른 자동화는?」: 위협 영역 재앙의 [행동] 능력 — 「[action][action]: Discard THIS.」(38) · 「[action]: Test [능력] (N). If you succeed, discard THIS.」(능력 둘 · 「to …」 꼴 포함).
TREACHERY_DISCARD = re.compile(r'^\[action\]\[action\]: Discard THIS\.$')
TREACHERY_TEST = re.compile(
    r'^\[action\]: Test \[(\w+)\](?: \((\d)\)(?: to [^.]+?)?)?(?: or \[(\w+)\])? \((\d)\)(?: to [^.]+?)?\. If you succeed, discard (?:THIS|this card)\.'
)


def flip_defeat_lines(card, text):
    out = []
    if card.get('type_code') == 'enemy' and 'Flip it over and resolve the text on its other side' in text and card.get('back_link'):
        out.append('쓰러지면 뒤집기')
    cross = re.search(r'Forced - If .+? is defeated: Cross (?:his|her|its|their) name off in (.+?)\.', re.sub(r'<[^>]+>', '', text))
    # 12-24 망령 「2해」: 손으로 「기록지에서 대원 지우기」를 적은 적(탐사대원 아홉)은 끝내기 창이 줄을 긋는다 — 알림을 만들지 않는다.
    crossed = any('기록지에서 대원 지우기' in line for line in manual_card_lines(card.get('code')))
    if card.get('type_code') == 'enemy' and cross and not crossed:
        where = cross.group(1)
        out.append('쓰러지면 알림: 캠페인 기록지' + ('' if 'Campaign Log' in where else ' 「' + where + '」') + '에서 이 이름을 지워요')
    shield = re.search(r'\[\[(\w[\w ]*?)\]\] enemies cannot be damaged', text)
    if card.get('type_code') in ('agenda', 'act') and shield and ' ' not in shield.group(1):
        out.append('적 피해 막기: ' + shield.group(1))
    casino = re.search(r'Each investigator who is at the same location as a ready \[\[(\w+)\]\] enemy raises their alarm level by (\d)', text)
    if card.get('type_code') == 'agenda' and casino:
        out.append('강제 적 시작: 특성 적과 같은 장소 경보 +%s %s' % (casino.group(2), casino.group(1)))
    killed = re.search(r'After an investigator defeats an? \[\[(\w+)\]\] enemy: Raise that investigator\'s alarm level by (\d)', text)
    if card.get('type_code') == 'agenda' and killed:
        out.append('쓰러뜨린 특성 적 경보 +%s %s' % (killed.group(2), killed.group(1)))
    return out


# 12-17 11:43 망령 「해」(이야기 카드): 뒷면 이야기 글 가운데 꼴이 정해진 문장 → 「이야기: <일>; <일>」. 뒷면 창의 단추가 앞면 카드(장소 · 적 · 재앙)에 한다.
STORY_SENTENCES = (
    (re.compile(r'^Add this (?:story )?card to the victory display\.$'), lambda card, found: '승점 더미로'),
    (re.compile(r'^Discard each card attached to this location\.$'), lambda card, found: '붙은 카드 버리기'),
    (re.compile(r'^The investigators may advance the current act or continue playing\.$'), lambda card, found: '주요목적 넘길 수 있음'),
    (
        re.compile(r'^Move each investigator and enemy at this location to (.+?)\.$'),
        lambda card, found: ('모두 옮기기 ' + pack_code_of(card, ('location',), found.group(1))) if pack_code_of(card, ('location',), found.group(1)) else None,
    ),
)


def story_lines(card, text):
    if card.get('type_code') != 'story':
        return []
    bare = re.sub(r'<blockquote>.*?</blockquote>', '', text, flags=re.S)
    steps = []
    for sentence in re.split(r'(?<=[.!])\s+|\n', re.sub(r'<[^>]+>', '', bare)):
        for pattern, make in STORY_SENTENCES:
            found = pattern.match(sentence.strip())
            step = found and make(card, found)
            if step and step not in steps:
                steps.append(step)
    return ['이야기: ' + '; '.join(steps)] if steps else []


def treachery_action_lines(card, text):
    if card.get('type_code') != 'treachery':
        return []
    out = []
    for line in own_name(card, text).split('\n'):
        bare = re.sub(r'<[^>]+>', '', line).strip()
        if TREACHERY_DISCARD.match(bare):
            out.append('단추 버리기 (행동 2): 행동 -2; 이 카드 버리기')
        found = TREACHERY_TEST.match(bare)
        if found:
            first, first_n, second, last_n = found.group(1), found.group(2), found.group(3), found.group(4)
            for skill, level in ((first, first_n or last_n), (second, last_n)):
                if skill in SKILL_WORDS:
                    word = SKILL_WORDS[skill]
                    out.append('단추 %s 판정 (%s) — 성공하면 버리기 (행동 1): 행동 -1; 판정 %s %s; 성공하면 이 카드 버리기' % (word, level, word, level))
    return out


# 12-17 08:54 「자산류도」: 게임 시작 때 첫 손에 있으면 플레이 · 결속 카드 찾기(들어올 때 · 단추).
_player_names = {}


_player_korean = {}


def player_code(name):
    if not _player_names:
        data = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'player.json')
        for card in load(data):
            key = (card.get('name_en') or card.get('name') or '').lower()
            _player_names.setdefault(key, card['code'])
            _player_korean.setdefault(card['code'], card.get('name') or '')
    return _player_names.get(name.strip().lower())


BONDED_ENTER = re.compile(r'^<b>Forced</b> - After THIS enters play: Search your bonded cards for (\d) copies of (.+?)\. Add 1 to your hand and shuffle the other (\d) into your deck\.')
BONDED_ACTION = re.compile(r'^(\[action\]|\[fast\]|\[reaction\] When your turn begins): Search your bonded cards for (.+?) and add it to your hand\.( \(Limit once per round\.\))?$')


def asset_extra_lines(card, text):
    if card.get('type_code') != 'asset':
        return []
    out = []
    for line in own_name(card, text).split('\n'):
        if re.search(r'When the game begins, if THIS is in your opening hand: Put it into play\.', line):
            out.append('시작 손에 있으면 내기')
        enter = BONDED_ENTER.match(line)
        if enter and player_code(enter.group(2)):
            out.append('강제 들어올 때: 결속에서 %s 손 1 덱 %s' % (player_code(enter.group(2)), enter.group(3)))
        fetch = BONDED_ACTION.match(re.sub(r'</?b>', '', line))
        if fetch and player_code(fetch.group(2)):
            code = player_code(fetch.group(2))
            action = fetch.group(1) == '[action]'
            label = _player_korean.get(code) or fetch.group(2)
            out.append('단추 결속에서 「%s」 손으로%s: 결속에서 %s 손 1%s' % (label, ' (행동 1)' if action else '', code, '; 행동 -1' if action else ''))
    return out


# 12-17 08:54 탑승물(특성 Vehicle 자산): 자리 수 · 옮기기 능력 · 시동 · 잠김 · 범람 없음.
VEHICLE_MOVE = re.compile(r'^\[action\](?: If you are this vehicle\'s driver)?: (?:(Draw the top card of the encounter deck)\. Then, m|M)ove (?:THIS|this vehicle) to a connecting (?:\[\[(\w+)\]\] )?location\.( \(Max once per round\.\))?$')


def vehicle_lines(card, text):
    if card.get('type_code') != 'asset' or 'Vehicle' not in (card.get('traits_en') or card.get('traits') or ''):
        return []
    bare = [re.sub(r'<[^>]+>', '', line).strip() for line in own_name(card, text).split('\n')]
    limit = next((found.group(1) for found in (re.search(r'Limit (\d) investigators in this vehicle', line) for line in bare) if found), '')
    out = ['탑승물' + (' 최대 ' + limit if limit else '')]
    for line in bare:
        move = VEHICLE_MOVE.match(line)
        if move:
            out.append(
                '탑승물 이동: ' + (move.group(2) or '아무') + (' 운전자' if 'driver' in line else '') + (' 조우 카드 먼저' if move.group(1) else '') + (' 라운드에 한 번' if move.group(3) else '')
            )
        if re.search(r'Spend 1 \[per_investigator\] clues, as a group: Blast off! Move THIS to a \[\[(\w+)\]\] location', line):
            out.append('탑승물 발사: ' + re.search(r'to a \[\[(\w+)\]\] location', line).group(1) + ' 단서 1 인원')
        if re.search(r'Forced - At the end of the enemy phase: Move THIS once\.', line):
            out.append('광차')
        if 'Flip this vehicle over' in line:
            out.append('탑승물 시동')
        if 'Investigators cannot enter or leave it' in line:
            out.append('탑승물 잠김')
        if 'treat your location as if it were unflooded' in line:
            out.append('탑승물 안 범람 없음')
        if re.search(r'may spend 1 \[per_investigator\] actions, as a group, to move THIS to a connecting location', line):
            out.append('탑승물 이동: 아무')
    return out


# 12-17 08:47 「다른 조사자에게 가는 피해 · 공포를 대신 받을 수 있다」 → 「대신 받기: 같은 장소( 이어진 장소)( 피해만|공포만)」.
GUARD_LINE = re.compile(r'^THIS may be assigned (damage and/or horror|damage|horror) dealt to other investigators at your location( and connecting locations)?\.$')


def guard_lines(card, text):
    if card.get('type_code') != 'asset':
        return []
    for line in own_name(card, text).split('\n'):
        found = GUARD_LINE.match(re.sub(r'<[^>]+>', '', line).strip())
        if found:
            only = {'damage': ' 피해만', 'horror': ' 공포만'}.get(found.group(1), '')
            return ['대신 받기: 같은 장소' + (' 이어진 장소' if found.group(2) else '') + only]
    return []


# 주요사건 · 목적 앞면의 때 맞춘 강제 — 적 단계 시작 · 끝, 라운드 끝. 특성 적이 그 장소 쪽으로 한 걸음 · 그 장소들의 특성 적마다 파멸.
THREAD_WHEN = {'At the end of the enemy phase': '적 끝', 'At the start of the enemy phase': '적 시작', 'At the end of the round': '라운드 끝', 'When the round ends': '라운드 끝'}
THREAD_STEP = re.compile(r'^Each (?:unengaged )?\[\[(\w+)\]\] enemy moves (?:1 location|once) towards? (?:the )?(.+?)\.$')
THREAD_DOOM = re.compile(r'^Place 1 doom on this agenda for each \[\[(\w+)\]\] enemy (?:in|at) (?:the )?(.+?)(?: or (?:the )?(.+?))?\.$')
STRUGGLE = 'you struggle for air'


def thread_forced_lines(card, text):
    if card.get('type_code') not in ('agenda', 'act'):
        return []
    out = []
    if 'Locations on the same row are connected to one another.' in text:
        out.append('판 연결: 같은 줄')
    if 'Each location is connected to each location adjacent to it' in text:
        out.append('판 연결: 이웃 칸')
    ocean = re.search(r'As an additional cost for you to move from one \[\[Ocean\]\] location to another while not in a vehicle, you must spend (\d) actions', text)
    if ocean:
        out.append('바다 이동 행동 ' + ocean.group(1))
    if 'Do not draw cards from the encounter deck during the mythos phase.' in text:
        out.append('신화 조우 없음')
    if 'When this agenda advances: Move all doom on it to the next agenda.' in text:
        out.append('넘길 때 파멸 이어 가기')
    if STRUGGLE in text:
        out.append('숨막힘: 5' + (' 범람 줄여도' if 'decrease the flood level' in text or "decrease your location's flood level" in text else '') + (' 차량' if 'or a vehicle' in text else ''))
    for line in own_name(card, text).split('\n'):
        found = FORCED_LINE.match(line)
        when = found and THREAD_WHEN.get(found.group(1))
        if not when:
            continue
        step = THREAD_STEP.match(found.group(2))
        doom = THREAD_DOOM.match(found.group(2))
        if step and place_codes(card, step.group(2)):
            out.append('강제 %s: 특성 적 한 걸음 %s → %s' % (when, step.group(1), place_codes(card, step.group(2))))
        elif doom:
            names = [name for name in doom.groups()[1:] if name]
            codes = [place_codes(card, name) for name in names]
            if all(codes):
                out.append('강제 %s: 파멸 적마다 %s @ %s' % (when, doom.group(1), '|'.join(codes)))
    return out


# 12-14 망령 「계속 할거 해」: 고르는 폭로(「You must either (choose one): …」 80장쯤). 폭로가 곧바로 고르기로 시작하는 카드만(판정 뒤 고르기 · 덧붙는 문장이 있는 카드는 안 읽는다).
# 선택지마다 표로 읽고, 못 읽은 선택지는 「손으로」 — 읽힌 선택지가 하나도 없으면 줄을 만들지 않는다.
CHOICE_HEAD = re.compile(r'^<b>Revelation</b> - (?:You must (?:either|decide|choose one)|Either|You must)(?: <i>)?(?: ?\(choose one\))?(?:</i>)?:? ?(.*)$')
CHOICE_START = re.compile(r'^<b>Revelation</b> - (?:You must (?:either|decide)\b|Either \(choose one\)|You must \(choose one\))')
AGENDA_NOTE = r'(?: ?\(this effect (?:can|may) cause the current agenda to advance\)|\. This effect can cause the(?: current)? agenda to advance)?'
TAKE_PART = r'(\d) (?:direct )?(damage|horror)'
OPTION_SENTENCES = (
    (re.compile(r'^take ' + TAKE_PART + r'(?: and ' + TAKE_PART + r')?$'),
     lambda found: [TAKE_WORDS[found.group(2)] + ' +' + found.group(1)] + ([TAKE_WORDS[found.group(4)] + ' +' + found.group(3)] if found.group(3) else [])),
    (re.compile(r'^spend (\d) clues?$'), lambda found: ['단서 -' + found.group(1)]),
    (re.compile(r'^lose (\d) actions?$'), lambda found: ['행동 -' + found.group(1)]),
    (re.compile(r'^lose (\d) resources?$'), lambda found: ['자원 -' + found.group(1)]),
    (re.compile(r'^place (\d) doom on the current agenda' + AGENDA_NOTE + r'$'), lambda found: ['파멸 +' + found.group(1)]),
    (re.compile(r'^draw (\d) cards? and place (\d) doom on the current agenda' + AGENDA_NOTE + r'$'),
     lambda found: ['카드 뽑기 ' + found.group(1), '파멸 +' + found.group(2)]),
    (re.compile(r'^discard the top (\d+) cards? of your deck$'), lambda found: ['덱 버리기 ' + found.group(1)]),
    (re.compile(r'^lose (\d) clues?$'), lambda found: ['단서 -' + found.group(1)]),
    (re.compile(r'^discard (\d) cards? at random from your hand$'), lambda found: ['손 무작위 버리기 ' + found.group(1)]),
    (re.compile(r'^take 1 (damage|horror) for each point you failed by$'), lambda found: ['모자란 만큼 ' + TAKE_WORDS[found.group(1)]]),
    (re.compile(r'^remove (\d) doom from the current agenda$'), lambda found: ['파멸 -' + found.group(1)]),
    (re.compile(r'^place (\d) of your clues on your location$'), lambda found: ['단서 놓기 ' + found.group(1)]),
    (re.compile(r'^choose and discard (\d) cards? from your hand$'), lambda found: ['손 ' + found.group(1) + '장 골라 버리기']),
)
EACH_OPTION = re.compile(r'^each investigator (takes|loses) (.+)$')


def option_line(text):
    """선택지 하나를 구문으로. 못 읽으면 「손으로」."""
    plain = text.strip().rstrip('.').strip()
    plain = plain[0].lower() + plain[1:] if plain else plain
    each = EACH_OPTION.match(plain)
    if each:
        plain = ('take ' if each.group(1) == 'takes' else 'lose ') + each.group(2).replace('an action', '1 action')
    for pattern, build in OPTION_SENTENCES:
        found = pattern.match(plain)
        if found:
            return ('모두: ' if each else '') + '; '.join(build(found))
    # 12-17 09:34 망령 「할 거 해」: 선택지가 문장 여럿이면 폭로 표로 한 문장씩(판정 + 실패하면 …) — 하나라도 못 읽으면 손으로.
    if not each:
        parts = read_sentences(sentences(text.strip()), REVEAL_SENTENCES + OPTION_EXTRA)
        if parts:
            return '; '.join(parts)
    return '손으로'


OPTION_EXTRA = (
    (re.compile(r'^Increase the flood level of your current location\.$'), lambda found: ['범람 올리기']),
    (re.compile(r'^Take (\d) (damage|horror) and THIS gains surge\.$'), lambda found: [TAKE_WORDS[found.group(2)] + ' +' + found.group(1), '조우 카드 뽑기 1']),
    (re.compile(r'^If you fail,? take (\d) (?:direct )?(damage|horror)(?: and (\d) (?:direct )?(damage|horror))?\.$'),
     lambda found: ['실패하면 ' + TAKE_WORDS[found.group(2)] + ' +' + found.group(1)]
     + (['실패하면 ' + TAKE_WORDS[found.group(4)] + ' +' + found.group(3)] if found.group(3) else [])),
)


# 12-14 망령 「할 수 있는거 전부 다 해」: 폭로가 연 판정의 「실패하면(실패한 만큼) A 또는 B 를 고른다」 — 선택지 둘을 위 표로 읽어
# 「실패하면 (모자란 만큼 )고르기: A | B」로. 둘 다 못 읽으면 만들지 않는다(None — 그 폭로 줄 전체를 안 만든다).
def fail_choice(found, each):
    made = [option_line(found.group(1)), option_line(found.group(2))]
    if all(option == '손으로' for option in made):
        return None
    return ['실패하면 ' + ('모자란 만큼 ' if each else '') + '고르기: ' + ' | '.join(option.replace('; ', ' 그리고 ') for option in made)]


def choice_options(lines):
    """폭로 줄과 그 아래 「- 」 줄에서 선택지 글들. 꼴이 안 맞으면 None."""
    head = CHOICE_HEAD.match(lines[0])
    bullets = [line[2:] for line in lines[1:] if line.startswith('- ')]
    extra = [line for line in lines[1:] if not line.startswith('- ') and not line.startswith('<b>') and not re.match(r'^[♦♣♥♠]', line)]
    if not head or extra:
        return None
    if bullets:
        return None if head.group(1) else bullets
    inline = re.sub(r'^Either ', '', head.group(1))
    parts = inline.split(', or ') if ', or ' in inline else inline.split(' or ')
    return parts if len(parts) == 2 else None


def choice_line(text):
    lines = text.split('\n')
    start = next((index for index, line in enumerate(lines) if CHOICE_START.match(line)), -1)
    options = choice_options(lines[start:]) if start >= 0 else None
    made = [option_line(option) for option in options or []]
    # 12-17 09:34: 다 못 읽어도 선택지가 둘 이상 읽히면 고르기 창은 띄운다(단추는 「손으로」 — 고른 것을 기록에 남긴다).
    return ['폭로 고르기: ' + ' | '.join(made)] if len(made) >= 2 else []


# 12-14: 참조 카드의 기호 토큰 줄에 붙은 실패 효과 — 「If you fail, take 1 horror.」 · 「If you fail, place 1 of your clues on your location.」만.
TOKEN_FAIL = re.compile(r'^\[(skull|cultist|tablet|elder_thing)\]:? ?(?:-?(?:\d+|X)\.|Reveal another (?:chaos )?token\.) If you fail, (?:take (\d) (damage|horror)|place (\d) of your clues on your location)\.$')
TOKEN_FAIL_HEAD = '토큰 실패 '
# 12-17 09:34 경보 수치: 「If you fail, raise your alarm level by n.」(달의 어두운 면 · 한탕과 허탕).
TOKEN_ALARM = re.compile(r'^\[(skull|cultist|tablet|elder_thing)\]:? ?(?:-?(?:\d+|X)\.|Reveal another (?:chaos )?token\.) If you fail, raise your alarm level by (\d)\.$')
# 12-16 22:29 망령 「이런류가 꽤 많으니까」: 「실패하면, (이번 능력 테스트를 한 후) 조우 덱과 버린 조우 카드 더미에서 [[구울]] 적을 하나 찾아 그 카드를 뽑습니다(. 조우 덱을 섞습니다)」
TOKEN_FIND = re.compile(r'^\[(skull|cultist|tablet|elder_thing)\]:? ?(?:-?(?:\d+|X)\.|Reveal another (?:chaos )?token\.) If you fail, (?:after this skill test, )?search the encounter deck and discard pile for an? (.+?) enemy,? and draw it(?:, ignoring its surge keyword)?\.(?: Shuffle the encounter deck\.)?$')
TRAIT_MARK = re.compile(r'\[\[([^\]]+)\]\]')


def find_word(target):
    traits = TRAIT_MARK.findall(target)
    return '|'.join(traits) if traits and TRAIT_MARK.sub('', target).replace(' or ', '').strip() == '' else '「' + target + '」'


# 12-16 22:36 망령 「추가 몬해?」: 조우 · 장소 · 주요사건 · 주요목적 · 이야기 · 적 카드의 「조우 덱과 버린 더미에서 X 를 찾아 (뽑는다 | 출현시킨다 | 놓는다)」 —
# 그 카드 창에 걸러진 찾기 단추(구문 「찾기: Ghoul|Geist」 · 「찾기: 「Swarm of Rats」」 · 「찾기: 적」). 어디에 · 몇 장 · 조건은 사람이 글을 보고 — 단추는 찾기 창만 연다.
# 게임에서 제거하는 글(remove … from the game)은 꺼내는 일이 아니라 뺀다.
CARD_FIND = re.compile(
    r'[Ss]earch the encounter deck(?:,| and) (?:the |encounter )?discard pile(?:,? and (?:the void|victory display|all (?:out-of-play|play) areas))?'
    r' for (1 copy of |a copy of |each copy of |1 \[per_investigator\] copies of |an? |1 |one )?(.+?)(?:,? and (?:draw|spawn|put|place)|, (?:draw|spawn)|\.)'
)
FIND_ENEMY = re.compile(r'^(.+?) enem(?:y|ies)$')
FIND_SKIP = re.compile(r'\b(?:him|her|both|following)\b|concealed|\bthe \d')
FIND_HEAD = '찾기: '


def find_target(target):
    """찾을 것의 글 → 구문 값(특성은 Ghoul|Geist, 아무 적은 「적」, 그 밖은 「이름」). 못 읽으면 빈 글."""
    if FIND_SKIP.search(target):
        return ''
    if target == 'enemy':
        return '적'
    enemy = FIND_ENEMY.match(target)
    name = enemy.group(1) if enemy else target
    if TRAIT_MARK.search(name):
        return find_word(name) if not TRAIT_MARK.sub('', name).replace(' or ', '').strip() else ''
    return '「' + name.strip() + '」' if re.match(r'^[A-Z][\w\'!-]*(?: [\w\'!-]+){0,4}$', name.strip()) else ''


def find_lines(card):
    if card.get('type_code') == 'scenario':
        return []
    out = []
    for field in ('text_en', 'text', 'back_text_en', 'back_text'):
        text = card.get(field) or ''
        if HANGUL.search(text) or 'remove' in text and 'from the game' in text and not CARD_FIND.search(text.split('remove')[0]):
            continue
        head = FIND_HEAD.replace(':', ' 뒷면:') if field.startswith('back') else FIND_HEAD
        for found in CARD_FIND.finditer(text):
            rest = text[found.end() : found.end() + 40]
            if re.match(r'^ ?(?:and )?remove', rest) or 'from the game' in rest:
                continue
            word = find_target(found.group(2).strip())
            if word and head + word not in out:
                out.append(head + word)
    return out


def token_fail_lines(card):
    out = []
    for side, field in (('앞', 'text_en'), ('뒤', 'back_text_en')):
        for line in (card.get(field) or '').split('\n'):
            finding = TOKEN_FIND.match(line)
            if finding:
                out.append(TOKEN_FAIL_HEAD + side + ' ' + finding.group(1) + ': 찾아 뽑기 ' + find_word(finding.group(2)))
                continue
            found = TOKEN_FAIL.match(line)
            if found:
                what = TAKE_WORDS[found.group(3)] + ' +' + found.group(2) if found.group(2) else '단서 놓기 ' + found.group(4)
                out.append(TOKEN_FAIL_HEAD + side + ' ' + found.group(1) + ': ' + what)
            alarm = TOKEN_ALARM.match(re.sub(r'<[^>]+>', '', line))
            if alarm:
                out.append(TOKEN_FAIL_HEAD + side + ' ' + alarm.group(1) + ': 경보 +' + alarm.group(2))
            if re.match(r'^\[(skull)\]:? ?-X\. X is half your alarm level \(rounded up\)\.$', re.sub(r'<[^>]+>', '', line)):
                out.append('토큰 X skull: 경보 절반')
    return out


# 12-19: 글에서 만든 장소 줄의 꼴을 바꾸면(장소 단추의 1회 표시 · 장소 판정의 「성공하면」) 전에 만든 줄을 새 줄로 바꾼다 — 같은 줄인지는 열쇠로 본다(장소 카드만).
MADE_KEYS = (
    ('단추 ', lambda line: line.split(': ', 1)[1] if ': ' in line else line),
    ('장소 판정: ', lambda line: line.split('; ', 1)[0]),
)


def refresh_made(kept, made, code):
    """손으로 적은 줄(auto_manual)은 바꾸지 않고, 손 줄과 열쇠가 같은 새 줄도 얹지 않는다(12-22 72034 · 11562 의 「성공하면」이 지워지던 것)."""
    hand = manual_card_lines(code)
    for head, key in MADE_KEYS:
        mine = {key(line) for line in hand if line.startswith(head)}
        made[:] = [line for line in made if not (line.startswith(head) and key(line) in mine and line not in hand)]
        kept[:] = [line for line in kept if not (line.startswith(head) and key(line) in mine and line not in hand)]
    changed = 0
    for head, key in MADE_KEYS:
        fresh = {key(line): line for line in made if line.startswith(head)}
        for index, line in enumerate(kept):
            if line.startswith(head) and key(line) in fresh and line != fresh[key(line)]:
                kept[index] = fresh[key(line)]
                changed += 1
    return changed


REACTION_HEAD = '단추 반응 — '


def refresh_reactions(kept, made):
    """글에서 만든 반응 단추는 전에 글에서 만든 같은 이름의 줄을 새 줄로 바꾼다(--manual 로 다시 돌려도 「때 …」가 들어가게). 바꾼 수."""
    fresh = {line.split(': ', 1)[0]: line for line in made if line.startswith(REACTION_HEAD)}
    changed = 0
    for index, line in enumerate(kept):
        head = line.split(': ', 1)[0]
        if head in fresh and line != fresh[head]:
            kept[index] = fresh[head]
            changed += 1
    return changed


FLIP_HEAD = '넘기면: '
_manual_cards = {}


def manual_card_lines(code):
    if not _manual_cards:
        path = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'auto_manual.json')
        _manual_cards.update(load(path).get('cards', {}))
        _manual_cards.setdefault('', [])
    return _manual_cards.get(code, [])


def refresh_flips(kept, made, code):
    """12-17 06:53: 전에 글에서 만든 넘기면 줄(읽다 멈춘 알림이 붙은 것)은 새로 읽은 줄이 더 많으면 바꾼다. 손으로 적은 넘기면 줄이 있는 카드는 그대로."""
    old = [line for line in kept if line.startswith(FLIP_HEAD)]
    new = [line for line in made if line.startswith(FLIP_HEAD)]
    alert = [line for line in old if '나머지 일은 카드 뒷면을 보고' in line]
    if not old or not new or not alert or any(line.startswith(FLIP_HEAD) for line in manual_card_lines(code)):
        return 0
    if len([line for line in new if line not in alert]) <= len([line for line in old if line not in alert]):
        return 0
    kept[:] = [line for line in kept if not line.startswith(FLIP_HEAD)] + new
    return len(new)


PARLEY_HEADS = ('단추 교섭 — ', '단추 판정 — ', '단추 능력 — ')


def refresh_parley(kept, made, code):
    """12-19: 글에서 만든 교섭 · 판정 단추는 새로 읽은 줄로 바꾼다(--manual 로 다시 돌려도 새 꼴이 들어가게). 손으로 적은 교섭 줄이 있는 카드는 그대로."""
    old = [line for line in kept if line.startswith(PARLEY_HEADS)]
    new = [line for line in made if line.startswith(PARLEY_HEADS)]
    if not old or not new or old == new or any(line.startswith(PARLEY_HEADS) for line in manual_card_lines(code)):
        return 0
    kept[:] = [line for line in kept if not line.startswith(PARLEY_HEADS)] + new
    return len(new)


# 12-19 19:26 망령 「진행시킬 수 있다 효과가 아닌데도 진행을 시켜버렸구만」: 주요사건 파멸 일은 「이 효과로 주요사건이 진행될 수 있습니다」인 카드만
# `파멸 +n 넘길 수 있음`(탁자는 그때만 한도를 바로 본다 — 그 밖은 신화 단계의 파멸 확인 때).
AGENDA_ADVANCE = re.compile(r'(?i)(?:can|may) cause the(?: current)? agenda to advance')
AGENDA_DOOM = re.compile(r'(?:(?<=[:;] )|(?<=리고 ))파멸 \+(\d+)(?=;|$| 그리고| /| \|)')


def mark_agenda_advance(card, kept):
    if not AGENDA_ADVANCE.search(english_text(card)):
        return 0
    changed = 0
    for index, line in enumerate(kept):
        if line.startswith(('폭로', '강제 ', '단추 ')):
            marked = AGENDA_DOOM.sub(lambda found: '파멸 +' + found.group(1) + ' 넘길 수 있음', line)
            changed += marked != line
            kept[index] = marked
    return changed


def merge_text_lines(out):
    """카드 글에서 만든 줄을 얹는다(같은 종류의 줄이 이미 있는 카드는 그 종류를 건너뛴다)."""
    data = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data')
    cards = load(os.path.join(data, 'player.json')) + load(os.path.join(data, 'encounter.json'))
    added = 0
    flip_ends = manual_flip_ends()
    for card in cards:
        made = lines_from_text(card)
        replace_acts(made, manual_card_lines(card['code']))
        if not made:
            continue
        kept = out['cards'].setdefault(card['code'], [])
        added += refresh_reactions(kept, made)
        added += refresh_made(kept, made, card['code']) if card.get('type_code') == 'location' else 0
        added += refresh_flips(kept, made, card['code'])
        added += refresh_if_reveals(kept, made)
        added += refresh_parley(kept, made, card['code'])
        added += mark_agenda_advance(card, kept)
        added += refresh_elder(kept, made, card['code'])
        made = [line for line in made if not line.startswith(ELDER_HEADS)]
        if card['code'] in manual_reveals():
            made = [line for line in made if not line.startswith(REVEAL_HEADS)]
        if card['code'] in flip_ends:
            made = [line for line in made if not line.startswith('넘기면 갈림: ')]
        before = list(kept)
        for heads in TEXT_KINDS:
            mine = [line for line in made if line.startswith(heads) and line not in kept]
            if mine and not any(line.startswith(heads) for line in before):
                kept += mine
                added += len(mine)
        if not kept:
            del out['cards'][card['code']]
    for card in cards:
        mine = token_fail_lines(card) if card.get('type_code') == 'scenario' else []
        kept = out['scen'].get(card['code'])
        if mine and kept is not None and not any(line.startswith(TOKEN_FAIL_HEAD) for line in kept):
            kept += mine
            added += len(mine)
        elif mine and kept is not None:
            # 찾아 뽑기 줄은 다른 토큰 실패 줄이 이미 있는 참조 카드에도 얹는다(12-16 회합 어려움의 「구울 적을 찾아 뽑기」).
            finds = [line for line in mine if (': 찾아 뽑기 ' in line or ': 경보 +' in line or line.startswith('토큰 X ')) and line not in kept]
            kept += finds
            added += len(finds)
    print('글에서 만든 줄', added)


# 시나리오 줄 가운데 SCED 에서는 나오지 않고 auto_manual.json 에만 적는 머리말 — --manual 로 다시 얹을 때 손으로 지운 줄도 자료에서 빠지게 한다
# (12-14 회합의 「진행 단추 1막 끝」을 주요목적 카드의 「넘기면:」으로 옮겼더니 옛 단추가 자료에 남았다).
MANUAL_ONLY_HEADS = ('진행 단추 ', '알림: ', '기록 ')
# 적힌 차례대로 하는 카드 줄 — auto_manual.json 에 이 머리말 줄이 있으면 자료의 같은 머리말 줄을 모두 걷고 손으로 적은 차례대로 다시 넣는다(12-14 회합 1막 뒷면에 줄을 끼워 넣었더니 끝에 붙었다).
ORDERED_HEADS = ('넘기면: ', '넘기면 갈림: ', '공개하면: ', '올리면: ')
# 12-19 20:17 망령 「던위치에 첫 등장하는 기믹이 먹통」(아포고몬의 빛): 손으로 적은 폭로 줄(「폭로: 」 · 「폭로 고르기: 」)이 있으면 글에서 만든 폭로 줄은 걷는다.
REVEAL_HEADS = ('폭로: ', '폭로 고르기: ')
# 12-22: 손으로 적은 행동 줄(「행동 조사: …; 성공하면 …」)은 글에서 만든 같은 행동 줄과 「판정을 연 뒤의 효과는 손으로」 참고 줄을 대신한다.
ACT_LINE = re.compile(r'^행동 [^:]+(?=:)')


def drop_same_tests(kept, lines):
    """12-22: 손으로 적은 단추가 같은 판정(능력 · 난이도)을 여는 장소는 글에서 만든 「장소 판정:」 줄을 걷는다(같은 능력이 두 번 뜨지 않게)."""
    asked = {found for line in lines if line.startswith('단추 ') for found in re.findall(r'판정 (?:의지|지식|힘|민첩) \d+', line)}
    kept[:] = [line for line in kept if line in lines or not (line.startswith('장소 판정: ') and '판정 ' + line[len('장소 판정: '):].split('; ')[0] in asked)]


def drop_same_reactions(kept, lines):
    """12-23 믿음의 길을 따라 · 숨겨진 회합 · 60177: 손으로 적은 강제 줄이 이미 하는 반응은 글에서 만든 「때 · 조건은 카드 글」 단추를 걷는다."""
    forced = ' '.join(line for line in lines if line.startswith('강제 '))
    kept[:] = [
        line
        for line in kept
        if line in lines or '때 · 조건은 카드 글): ' not in line or not all(step in forced for step in line.split('): ', 1)[1].split('; '))
    ]


def replace_acts(kept, lines):
    drop_same_tests(kept, lines)
    drop_same_reactions(kept, lines)
    heads = {ACT_LINE.match(line).group() for line in lines if ACT_LINE.match(line)}
    # 12-23 카르코사의 첨탑: 손으로 「단추 조사 — …」를 적었으면 글에서 만든 「행동 조사」는 같은 능력이다.
    heads |= {'행동 ' + kind for kind in ('조사', '전투', '회피') if any(line.startswith('단추 ' + kind + ' —') for line in lines)}
    # 12-22 일진광풍 · 「여기로 와 보시지!」: 손으로 「내면:」만 적은 카드는 글에서 만든 행동 줄을 모두 걷는다(내면 하는 일이 판정까지 연다).
    if not heads and any(line.startswith('내면:') for line in lines):
        heads = {ACT_LINE.match(line).group() for line in kept if ACT_LINE.match(line)}
    # 글에서 만든 「단추 능력」은 손으로 단추를 적은 카드에서는 걷는다(같은 능력이 두 번 뜨지 않게 — 주의 돌리기 · 골절삭 톱).
    if any(line.startswith('단추 ') for line in lines):
        kept[:] = [line for line in kept if line in lines or not line.startswith(PLAYER_HEAD)]
    # 12-22 망령 「더 자동화 해 남은 것도」(유인 두 번 회피): 손으로 「내면:」을 적은 카드는 글에서 만든 「내면:」을 걷고, 「손으로 해 주세요」 참고 줄도 손 줄이 대신한다.
    if any(line.startswith('내면:') for line in lines):
        kept[:] = [line for line in kept if line in lines or not line.startswith('내면:')]
    if heads or any(line.startswith(('내면:', '올리면:')) for line in lines):
        kept[:] = [line for line in kept if line in lines or line not in (EVENT_NOTE, BONUS_NOTE)]
    if heads:
        # 비용을 못 읽어 「비용은 손으로」라고 둔 줄은 손으로 적은 같은 종류의 줄이 대신한다(브라우닝 자동소총 · 수갑).
        heads |= {head.split()[0] + ' ' + head.split()[1] + ' (' + COST_BY_HAND + ')' for head in heads}
        kept[:] = [line for line in kept if line in lines or not (line in (EVENT_NOTE, BONUS_NOTE) or (ACT_LINE.match(line) and ACT_LINE.match(line).group() in heads))]


_manual_reveals = set()


def manual_reveals():
    """손으로 폭로 줄을 적은 카드 번호들 — 글에서 만든 폭로 줄을 얹지 않는다(REVEAL_HEADS)."""
    if not _manual_reveals:
        manual = load(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'auto_manual.json'))
        _manual_reveals.update(code for code, lines in manual.get('cards', {}).items() if any(line.startswith(REVEAL_HEADS) for line in lines))
    return _manual_reveals


def manual_flip_ends():
    """결말로 가는 뒷면을 손으로 적은 카드 번호들(「넘기면: [목적에 X] 결말 R3」) — 저절로 고르니 답을 묻는 「넘기면 갈림」을 만들지 않는다."""
    manual = load(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'auto_manual.json'))
    return {code for code, lines in manual.get('cards', {}).items() if any(line.startswith('넘기면: [목적에 ') for line in lines)}


def merge_manual(out, again=False):
    """손으로 보탠 구문 줄(tools/auto_manual.json)을 얹는다 — SCED 의 도우미 스크립트를 구문으로 옮겨 적은 것들.
    again: 이미 한 번 얹은 자료 위에 다시 얹는다(--manual) — 줄이 다 들어 있는 카드 · 시나리오는 건드리지 않는다
    (더미 줄을 떼었다 붙이면 준비 차례가 바뀐다 — 12-09 처음 돌렸을 때 시나리오 158개의 줄 순서가 섞였다)."""
    manual = load(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'auto_manual.json'))
    for bucket in ('cards', 'scen'):
        for code, lines in manual.get(bucket, {}).items():
            if code.startswith(SCRIPT_KEY):
                replace_script(out[bucket], code[len(SCRIPT_KEY):], lines)
                continue
            kept = out[bucket].setdefault(code, [])
            if any(line.startswith(REVEAL_HEADS) for line in lines):
                kept[:] = [line for line in kept if not line.startswith(REVEAL_HEADS) or line in lines]
            replace_acts(kept, lines)
            if again:
                kept[:] = [line for line in kept if not line.startswith(MANUAL_ONLY_HEADS) or line in lines]
                ordered = tuple(head for head in ORDERED_HEADS if any(line.startswith(head) for line in lines))
                kept[:] = [line for line in kept if not ordered or not line.startswith(ordered)]
            if again and all(line in kept for line in lines if line != NO_PILES):
                continue
            kept[:] = [line for line in kept if not line.startswith(SCRIPT_PREFIX)]
            if any(line == NO_PILES or MAKES_PILE.match(line.split('] ')[-1]) for line in lines):
                kept[:] = [line for line in kept if not line.startswith(PILE_PREFIX)]
            kept += [line for line in lines if line not in kept and line != NO_PILES]


# 12-09 SCED 폴더 없이 손으로 적은 줄(auto_manual.json)만 다시 얹을 때: python -I tools/build_auto.py --manual
# 줄이 다 들어 있는 카드 · 시나리오는 건드리지 않으므로(merge_manual 의 again) 새로 적은 줄만 들어간다.
MANUAL_ONLY = '--manual'


# 12-14 망령 「할 거 계속 해」: 안내서에 늘 같은 시작 장소가 적힌 시나리오(tools/starts.json — build_guide.py 가 만든다)는 준비 끝에 조사자를 거기 놓는다.
# 「조사자 이동」 줄이 이미 있는 시나리오(TTS 자료 · 손으로 적은 것 · 질문으로 갈리는 것)는 그대로 둔다.
START_STEP = '세팅: 조사자 이동 '


# 12-14 망령 「품이 드는거 전부 다 해」: 배치 자료가 없는 시나리오(TTS 자료의 시작 배치도, 장소를 놓는 세팅 줄도 없는 것)에만
# 안내 자료의 배치 그림(tools/layouts.json — build_guide.py)을 「세팅: 장소 놓기」 줄로 얹는다. 시작 장소 줄보다 먼저 얹어야 조사자가 그 장소에 선다.
PLACES_HEAD = '세팅: 장소 놓기 '
LAYS_OUT = re.compile(r'세팅: (?:장소 놓기|더미 .*장소에 놓기|더미 .*이어진 자리)')


def merge_layouts(out):
    here = os.path.dirname(os.path.abspath(__file__))
    path = os.path.join(here, 'layouts.json')
    scenes = load(os.path.join(here, '..', 'data', 'sced.json'))['scen']
    added = 0
    for reference, placed in (load(path) if os.path.exists(path) else {}).items():
        lines = out['scen'].setdefault(reference, [])
        mine = [line for line in lines if line in placed]
        others = [line for line in lines if line not in placed]
        if (scenes.get(reference) or {}).get('start') or any(LAYS_OUT.search(line) for line in others):
            lines[:] = others
            continue
        lines[:] = placed + others if not mine else lines
        added += 1
    print('배치 그림을 얹은 시나리오', added)


# 12-17 04:15 망령 「지하 세계의 포식자 세팅도 제대로 못 하네요」 · 「잊힌 시대 탐험이라던지 등등도」: SCED 자료에 처음 놓이는 장소가 배치 그림보다 적고
# 손으로 적은 배치 줄도 없는 시나리오에 안내서 배치 그림(tools/layout_grids.json — build_guide.py layout_grid)을 얹는다.
# 칸마다: 같은 이름의 장소가 그 칸 하나뿐이면 「장소 놓기 판1|판2 @ 줄,칸」(무작위 판 — 판에 있던 것이면 옮긴다), 같은 이름이 여러 칸이면
# 그 이름의 카드를 더미 「배치_n」로 섞어 「더미 배치_n에서 놓기」(더미에 이미 있으면 그 더미에서). 맞는 카드를 못 찾은 칸이 있으면 그 시나리오는 싣지 않는다(보고).
NAME_KEY = re.compile(r'[^a-z]')
PILE_LINE = re.compile(r'^세팅: 더미 (\S+): (\S+)')


def name_key(name):
    return NAME_KEY.sub('', (name or '').lower())


# 배치 그림에 있어도 준비 때 놓지 않는 칸: 은폐 카드 자리(흔적도 없이), 탐험으로 나올 자리(쓸쓸한 황야의 암굴 — 안내서가 따로 두라고 한다).
GRID_SKIP_TOKENS = ('concealed_mini',)
GRID_SKIP = {'10549': '암굴은 따로 둔다', '11553': '장소는 조우 덱에 섞는다(손으로 적은 진행 단추)'}


def is_place_cell(token, cards):
    """장소가 아닌 칸(헴록 베일의 운명 「우주에서 온 특사」 적 · 은폐 카드 자리)은 빼고 — 적 · 카드는 시나리오 줄이 따로 놓는다."""
    card = cards.get(token.replace('_back', '')) or {'type_code': 'location'}
    return token not in GRID_SKIP_TOKENS and card.get('type_code') == 'location'


def split_by_layout(grid, bare, by_name):
    """같은 이름의 카드를 배치 그림마다 나눠 쓰면(겹치는 장이 없으면) 이 그림이 쓰는 장들 — 나눠 쓰지 않으면 빈 목록."""
    twins = next((set(codes) for codes in by_name.values() if bare in codes), set())
    drawn = [{cell[2].replace('_back', '') for cell in cells} & twins for cells in (grid.get('layouts') or {}).values()]
    drawn = [codes for index, codes in enumerate(drawn) if codes and codes not in drawn[:index]]
    apart = len(drawn) > 1 and sum(len(codes) for codes in drawn) == len(set().union(*drawn))
    return sorted(next(codes for codes in drawn if bare in codes)) if apart else []


def grid_lines(reference, grid, lines, scene, cards, exact=False):
    piles = {found.group(1): found.group(2).split('|') for found in map(PILE_LINE.match, lines) if found}
    reference_card = cards.get(reference) or {}
    # 같은 번호의 사본(천 가지 무시무시한 형체 「아래층 문」 2장)도 장수대로 — SCED 의 따로 둔 카드 · 더미 · 카드 자료의 장수 가운데 많은 쪽.
    copies = {}
    for listed in ([spot[0] for spot in scene.get('start') or []], scene.get('aside') or [], *piles.values()):
        for code in set(listed):
            copies[code] = max(copies.get(code, 0), listed.count(code))
    for code, card in cards.items():
        if card.get('encounter_code') == reference_card.get('encounter_code'):
            copies[code] = max(copies.get(code, 0), card.get('quantity') or 1)
    by_name, by_back = {}, {}
    for code in sorted(copies):
        if (cards.get(code) or {}).get('type_code') == 'location':
            by_name.setdefault(name_key(cards[code].get('name_en')), []).extend([code] * copies[code])
            by_back.setdefault(cards[code].get('back_name') or code, []).extend([code] * copies[code])

    def group_of(token):
        # 「06179_back」= 공개 전 면(위층 문)이 같은 카드 가운데 무작위(천 가지 무시무시한 형체 — 서재 · 침실 · 다락방).
        bare = token[: -len('_back')] if token.endswith('_back') else token
        # 배치 그림마다 같은 이름의 다른 카드를 쓰면(피의 강 — 새벽 13020 / 황혼 13021) 그 그림이 쓰는 카드만.
        mine = split_by_layout(grid, bare, by_name) if exact and bare in cards else []
        if mine:
            return mine
        if bare != token and bare in cards and cards[bare].get('back_name'):
            return by_back.get(cards[bare]['back_name']) or [bare]
        # 배치 그림이 여럿(판본마다)이면 그림이 적은 면이 그 판본의 면이다(춤추는 광기 「카페 루나」 09600a / 09600b) — 그 카드 그대로.
        if bare in cards and exact and re.search(r'\d[a-z]$', bare):
            return [bare]
        if bare in cards:
            return by_name.get(name_key(cards[bare].get('name_en'))) or [bare]
        wanted = name_key(grid['names'].get(token) or token)
        close = difflib.get_close_matches(wanted, list(by_name), n=1, cutoff=0.8)
        return by_name.get(close[0]) if close else None

    groups = [group_of(token) for _, _, token in grid['cells']]
    # 이름이 아닌 자리 이름(가장 긴 밤 「atwood_farm」 — 농장의 여러 장소)은 아직 안 쓴 SCED 장소 더미 가운데 칸 수만큼 있는 것이 하나뿐이면 그 더미.
    used = {code for group in groups if group for code in group}
    for token in {token for (_, _, token), group in zip(grid['cells'], groups) if not group and token.replace('_back', '') not in cards}:
        count = sum(1 for _, _, cell in grid['cells'] if cell == token)
        fits = [codes for codes in piles.values() if len(codes) >= count and not set(codes) & used and all((cards.get(code) or {}).get('type_code') == 'location' for code in codes)]
        if len(fits) == 1:
            groups = [fits[0] if cell == token else group for (_, _, cell), group in zip(grid['cells'], groups)]
            used |= set(fits[0])
    # 못 맞춘 칸(춤추는 광기 2판의 「hotel」 — 이 시나리오 카드에 없는 이름)은 빼고 나머지만 놓는다. 다 못 맞추면 싣지 않는다.
    cells = [(cell, group) for cell, group in zip(grid['cells'], groups) if group]
    if not cells:
        return None
    groups = [group for _, group in cells]
    # 처음부터 판에 있는 장소(SCED 시작 장소)는 더미로 섞지 않고 칸으로 옮긴다(과거로부터의 메아리 — 고요한 복도 2장이 겹쳐 놓이던 것).
    on_board = [spot[0] for spot in scene.get('start') or []]
    made, pile_of = [], {}
    for ((row, column, token), group) in cells:
        here = [code for code in on_board if code in group]
        if here:
            on_board.remove(here[0])
            made.append('세팅: 장소 놓기 {} @ {},{}'.format(here[0], row, column))
            continue
        # 그 칸의 카드가 이름이 모두 같은 SCED 더미에 있으면(과거로부터의 메아리 — 층마다 더미) 그 더미에서.
        same = [name for name, codes in piles.items() if token.replace('_back', '') in codes and all(code in group for code in codes)]
        if same:
            made.append('세팅: 더미 {}에서 놓기 @ {},{}'.format(same[0], row, column))
            continue
        key = tuple(group)
        if groups.count(group) == 1:
            made.append('세팅: 장소 놓기 {} @ {},{}'.format('|'.join(group), row, column))
            continue
        if key not in pile_of:
            mine = [name for name, codes in piles.items() if set(group) <= set(codes)]
            pile_of[key] = mine[0] if mine else '배치_{}'.format(len(pile_of) + 1)
            made += [] if mine else ['세팅: 더미 {}: {}'.format(pile_of[key], '|'.join(group))]
        made.append('세팅: 더미 {}에서 놓기 @ {},{}'.format(pile_of[key], row, column))
    # 배치 그림에 없는 시작 장소는 따로 둔 카드로 거둔다(칸이 겹치지 않게).
    made += ['세팅: 장소 거두기 ' + code for code in on_board if not any(code in group for group in groups)]
    return made


GRID_NOTE = '알림: 장소는 안내서의 배치 그림대로 놓았어요(무작위로 고르는 판 · 같은 이름의 장소는 섞어서).'
PLACES_LAID = re.compile(r'(?:에서 (?:밑에서 )?놓기 @|옆에 놓기|섞어 놓기|무작위 장소 놓기)')


def merge_grids(out):
    here = os.path.dirname(os.path.abspath(__file__))
    path = os.path.join(here, 'layout_grids.json')
    scenes = load(os.path.join(here, '..', 'data', 'sced.json'))['scen']
    cards = {card['code']: card for card in load(os.path.join(here, '..', 'data', 'encounter.json'))}
    added, missed = [], []
    made_before = out.pop('gridMade', {})
    out['gridMade'] = {}
    for reference, grid in (load(path) if os.path.exists(path) else {}).items():
        grid = dict(grid, cells=[cell for cell in grid['cells'] if is_place_cell(cell[2], cards)])
        lines = out['scen'].setdefault(reference, [])
        before = made_before.get(reference) or []
        lines[:] = [line for line in lines if line not in before and line != GRID_NOTE]
        scene = scenes.get(reference) or {}
        if reference in GRID_SKIP or not grid['cells'] or len(scene.get('start') or []) >= len(grid['cells']) or any(LAYS_OUT.search(line) or PLACES_LAID.search(line) for line in lines):
            continue
        made = grid_lines(reference, grid, lines, scene, cards)
        if made is None:
            missed.append(reference)
            continue
        at = max([index + 1 for index, line in enumerate(lines) if PILE_LINE.match(line)] or [0])
        lines[at:at] = made + [GRID_NOTE]
        out['gridMade'][reference] = made
        added.append(reference)
    print('배치 그림 칸을 얹은 시나리오', len(added), ' '.join(added), '· 못 맞춘', missed)


# 더미를 쓰는 줄(「더미 도시에서 놓기」)이 더미를 만드는 줄보다 앞에 있으면(손으로 적은 줄이 앞에 붙는다 — 옛것의 도시) 만드는 줄을 첫 쓰임 앞으로 올린다.
def hoist_piles(out):
    moved = 0
    for lines in out['scen'].values():
        for index, line in list(enumerate(lines)):
            found = PILE_LINE.match(line)
            first = next((at for at, other in enumerate(lines) if found and other != line and '더미 ' + found.group(1) + '에서' in other), None)
            if found and first is not None and first < lines.index(line):
                lines.remove(line)
                lines.insert(first, line)
                moved += 1
    print('더미 만드는 줄을 앞으로', moved)


# 12-23 이스인 관찰자: 손으로 적은 준비 줄을 고쳐 다시 얹으면 새 줄이 뒤에 붙어 차례가 어긋난다(장소를 놓기 전에 그 장소에 카드를 놓음).
# 손 줄이 서 있던 자리들에 auto_manual.json 에 적힌 차례대로 다시 채운다 — 다른 도구가 만든 줄의 자리는 그대로.
SETUP_LINE = re.compile(r'^(?:\[[^\]]+\] )*(?:세팅|시작 적|알림|기록[^:]*): ')


def drop_twice_asked(out):
    """저절로 만든 「손으로」 줄 가운데 손으로 적은 줄이 대신하는 것을 걷는다: 순찰 갈 곳 ·
    「넘기면 갈림」으로 묻는 뒷면에 남은 「넘기면 고르기: 손으로 | 손으로」 · 「나머지는 손으로」 알림을 걷는다(12-23 — 같은 물음이 두 번 떴다)."""
    flipped = set(re.findall(r'\b\d{5}b\b', ' '.join(line for lines in out['cards'].values() for line in lines if line.startswith('넘기면'))))
    for code, lines in out['cards'].items():
        if len([line for line in lines if line.startswith('순찰: ')]) > 1:
            lines[:] = [line for line in lines if line != '순찰: 손으로']
        # 12-23: 조사 · 전투 · 회피가 이미 단추로 처리되는 카드(남은 「행동 …」 줄이 없음)에 붙은 보정 알림.
        if not any(line.startswith('행동 ') for line in lines):
            lines[:] = [line for line in lines if line != BONUS_NOTE]
        if code in flipped:
            lines[:] = [line for line in lines if not (line.startswith('폭로: 알림 ') and '나머지 폭로는 카드대로' in line)]
        if any(line.startswith('넘기면 갈림: ') for line in lines):
            lines[:] = [line for line in lines if not re.fullmatch(r'넘기면 고르기: 손으로( \| 손으로)*', line) and '뒷면의 나머지 일은 카드 뒷면을' not in line]


def settle_order(out):
    here = os.path.dirname(os.path.abspath(__file__))
    for reference, wanted in load(os.path.join(here, 'auto_manual.json')).get('scen', {}).items():
        lines = out['scen'].get(reference, [])
        # 「[준비n=답] …」 줄은 merge_questions 가 늘 맨 끝에 다시 얹으니 빼고 센다.
        written = [line for line in wanted if SETUP_LINE.match(line) and not ASKED_KEY.match(line) and line in lines]
        spots = [index for index, line in enumerate(lines) if line in written]
        if len(spots) == len(written):
            for index, line in zip(spots, written):
                lines[index] = line


# 안내 자료에서 저절로 만든 알림 가운데 손으로 적은 세팅 줄이 이미 하는 것(대의를 위하여 · 춤추는 광기)은 걷는다 — auto_manual.json 의 scenDrop { 시나리오: [알림 속 글] }.
def drop_settled_notes(out):
    here = os.path.dirname(os.path.abspath(__file__))
    for reference, words in load(os.path.join(here, 'auto_manual.json')).get('scenDrop', {}).items():
        lines = out['scen'].get(reference, [])
        # 「세팅: …」으로 적은 것은 그 줄 그대로를 걷는다(판본마다 시작 장소가 다른 열쇠 의회).
        lines[:] = [line for line in lines if line not in words and ('알림: ' not in line or not any(word in line for word in words))]


# 시작 장소를 놓는 줄이 「조사자 이동」보다 뒤에 있으면(손으로 적은 배치 — 피의 강) 이동 줄을 마지막 「장소 놓기」 줄 뒤로 내린다.
def seat_after_places(out):
    for lines in out['scen'].values():
        for line in [line for line in lines if re.match(r'^세팅: 조사자 이동 \d\S*$', line)]:
            code, start = line.split()[-1], lines.index(line)
            laid = [index for index, other in enumerate(lines) if '세팅: 장소 놓기 ' in other and code in re.split(r'[ |]', other)]
            if laid and min(laid) > start:
                last = max(index for index, other in enumerate(lines) if '세팅: 장소 놓기 ' in other)
                lines.insert(last, lines.pop(start))


# 12-17 04:34 망령 「해」(가이드가 시작 장소를 정해 두었는데도 판 위에서 고르라고 묻던 시나리오): 캠페인 안내(data/story — 한국어 · 영어)의
# 「모든 조사자는 ‘X’에서 시작합니다」 · 「Each investigator begins play at X.」가 한 장소로만 나오면(갈래마다 같은 곳이어도) 「세팅: 조사자 이동」을 얹는다.
# 갈래마다 다른 곳(서부 장벽 · 비통의 그늘 …) · 「원하는 곳」 · 「가장 왼쪽」처럼 이름이 없는 것은 전처럼 판 위 띠에서 고른다.
START_KO = re.compile(r'모든 조사자는 ‘([^’]+)’에서 시작합니다')
START_EN = re.compile(r'[Ee]ach investigator begins play (?:at|in) (?:the )?([A-Z][^.,(<]*?)\.')


def guide_texts(here):
    """참조 카드 → 그 시나리오 차례의 글들(data/story — build_story.py)."""
    texts = {}
    for path in glob.glob(os.path.join(here, '..', 'data', 'story', '*.json')):
        for scene in (load(path).get('scenes') or {}).values():
            said = json.dumps(scene.get('steps') or {}, ensure_ascii=False)
            for reference in scene.get('refs') or []:
                texts.setdefault(reference, []).append(re.sub(r'<[^>]+>', '', said))
    return texts


def start_code(name, english, codes, cards):
    """안내의 장소 이름 → 그 시나리오 카드 번호(한국어 이름 · 「이름(부제)」 · 영어 이름)."""
    base, _, sub = name.partition('(')
    for code in codes:
        card = cards.get(code) or {}
        if card.get('type_code') != 'location':
            continue
        if english and name_key(card.get('name_en')) == name_key(name):
            return code
        if not english and card.get('name') == base.strip() and (not sub or sub.rstrip(')') in (card.get('subname') or card.get('name') or '')):
            return code
    return ''


def merge_guide_starts(out):
    here = os.path.dirname(os.path.abspath(__file__))
    scenes = load(os.path.join(here, '..', 'data', 'sced.json'))['scen']
    cards = {card['code']: card for card in load(os.path.join(here, '..', 'data', 'encounter.json'))}
    added, missed = [], []
    for reference, texts in sorted(guide_texts(here).items()):
        lines = out['scen'].get(reference)
        if lines is None or any('조사자 이동' in line for line in lines):
            continue
        names = {found for text in texts for found in START_KO.findall(text)}
        english = {found.strip() for text in texts for found in START_EN.findall(text)}
        if len(names) + len(english) != 1:
            continue
        scene = scenes.get(reference) or {}
        listed = [spot[0] for spot in scene.get('start') or []] + list(scene.get('aside') or [])
        listed += [code for line in lines for code in re.findall(r'\b\d{5}[a-z]?\b', line)]
        listed += [code for code, card in cards.items() if card.get('encounter_code') == (cards.get(reference) or {}).get('encounter_code')]
        name = (names or english).pop()
        code = start_code(name, bool(english), listed, cards)
        if code:
            lines.append(START_STEP + code)
            added.append(reference)
        else:
            missed.append(reference + ' ' + name)
    print('안내의 시작 장소 줄', len(added), ' '.join(added), '· 못 찾은 장소', missed)


def merge_starts(out):
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'starts.json')
    added = 0
    for reference, place in (load(path) if os.path.exists(path) else {}).items():
        lines = out['scen'].setdefault(reference, [])
        if not any('조사자 이동' in line for line in lines):
            lines.append(START_STEP + place)
            added += 1
    print('시작 장소 줄', added)


# 12-14 망령 「계 속 계 속 해」: 안내 자료의 준비 갈림에서 만든 「질문」 · 답에 따른 「알림」 줄(tools/setup_questions.json — build_guide.py 가 만든다).
# 질문 줄이 하나도 없는 시나리오에만 얹는다(TTS 자료 · 손으로 적은 질문이 우선). 전에 얹은 줄(키가 「준비n」)은 걷고 다시 얹는다.
ASKED_KEY = re.compile(r'^(?:질문 준비\d+: |\[준비\d+=)')


def merge_questions(out):
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'setup_questions.json')
    added = 0
    manual_scen = load(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'auto_manual.json')).get('scen', {})
    for reference, asked in (load(path) if os.path.exists(path) else {}).items():
        lines = out['scen'].setdefault(reference, [])
        lines[:] = [line for line in lines if not ASKED_KEY.match(line)]
        # 12-22 22:12 갈리는 주요목적: 손으로 적은 질문이 있어도, 손으로 적은 「[준비n=답] …」 줄이 있으면 저절로 만든 질문도 함께 쓴다는 뜻이다.
        wanted = any(line.startswith('[준비') for line in manual_scen.get(reference, []))
        if wanted or not any(line.startswith('질문 ') and not line.startswith('질문 선택') for line in lines):
            lines += asked
            # 12-21 시작 장소 빈 곳(춤추는 광기): 저절로 만든 질문의 답에 손으로 건 줄(auto_manual 의 「[준비n=답] …」)은 질문 뒤에 다시 얹는다(위에서 같이 걷혔다).
            lines += [line for line in manual_scen.get(reference, []) if line.startswith('[준비') and line not in lines]
            added += 1
    print('펴기 전 질문을 얹은 시나리오', added)


# 12-17 04:08 망령 「지금 해」(캠페인 가이드의 혼돈 주머니): tools/setup_bags.json(build_guide.py SetupBags — 준비 차례의 토큰 효과)을 얹는다.
# 손으로 적은 주머니 줄(「캠페인 주머니」 · 「주머니 바꾸기」)이 있는 시나리오는 그대로 둔다. 같은 글의 질문이 이미 있으면(기록지 질문 「준비n」) 그 키로 바꾸고 질문은 하나만.
BAG_HEADS = ('세팅: 캠페인 주머니 ', '세팅: 주머니 바꾸기 ')
GUARD = re.compile(r'\[([^=\]]+)=')
# 이 도구가 지은 갈림 물음은 「선택n」 — 손으로 적은 「질문 선택: …」(11688a)은 지우지 않는다.
MADE_ASK = re.compile(r'질문 선택\d')


def bag_line(line):
    return re.sub(r'^(?:\[[^\]]+\] )+', '', line).startswith(BAG_HEADS)


def merge_bags(out):
    here = os.path.dirname(os.path.abspath(__file__))
    path = os.path.join(here, 'setup_bags.json')
    made = (load(path) if os.path.exists(path) else {}).get('lines', {})
    grids = load(os.path.join(here, 'layout_grids.json'))
    scenes = load(os.path.join(here, '..', 'data', 'sced.json'))['scen']
    cards = {card['code']: card for card in load(os.path.join(here, '..', 'data', 'encounter.json'))}
    before = out.pop('bagMade', {})
    out['bagMade'] = {}
    added = 0
    for reference, lines in made.items():
        have = out['scen'].setdefault(reference, [])
        have[:] = [line for line in have if line not in (before.get(reference) or []) and not MADE_ASK.match(line)]
        expanded = expand_bag_lines(reference, lines, have, grids.get(reference) or {}, scenes.get(reference) or {}, cards)
        if not any(not line.startswith('질문 ') for line in expanded):
            continue
        asked = {line.split(' = ')[0].split(': ', 1)[1]: line.split(':')[0][3:] for line in have if line.startswith('질문 ')}
        keys, mine = {}, []
        for line in expanded:
            if line.startswith('질문 '):
                key, text = line[3:].split(':')[0], line.split(' = ')[0].split(': ', 1)[1]
                if text in asked:
                    keys[key] = asked[text]
                    continue
            mine.append(GUARD.sub(lambda found: '[' + keys.get(found.group(1), found.group(1)) + '=', line))
        # 배치 줄이 「조사자 이동」보다 앞에 오게 — 더미를 만든 줄 바로 뒤에.
        at = max([index + 1 for index, line in enumerate(have) if PILE_LINE.match(line)] or [0])
        have[at:at] = mine
        out['bagMade'][reference] = mine
        added += 1
    print('준비의 혼돈 주머니 · 갈리는 배치 그림을 얹은 시나리오', added)


LAYOUT_MARK = re.compile(r'^((?:\[[^\]]+\] )*)배치 그림 (\S+)$')


def expand_bag_lines(reference, lines, have, grid, scene, cards):
    """setup_bags 의 줄을 그 시나리오에 맞춘다: 손으로 적은 주머니 줄이 있으면 주머니 줄은 빼고, 배치 줄이 이미 있으면 배치 그림 표시는 빼고,
    배치 그림 표시(「[선택1=…] 배치 그림 <id>」)는 그 갈래의 장소 놓기 줄로 편다. 남은 줄이 쓰지 않는 질문은 뺀다."""
    manual_bag = any(bag_line(line) for line in have)
    placed = any(LAYS_OUT.search(line) or PLACES_LAID.search(line) for line in have)
    out = []
    for line in lines:
        mark = LAYOUT_MARK.match(line)
        if mark:
            cells = [cell for cell in (grid.get('layouts') or {}).get(mark.group(2)) or [] if is_place_cell(cell[2], cards)]
            enough = len(scene.get('start') or []) >= len(cells)
            laid = None if placed or enough or not cells else grid_lines(reference, dict(grid, cells=cells), have, scene, cards, exact=True)
            out += [mark.group(1) + made for made in laid or []]
        elif not (manual_bag and bag_line(line)):
            out.append(line)
    used = {key for line in out if not line.startswith('질문 ') for key in GUARD.findall(line)}
    return [line for line in out if not line.startswith('질문 ') or line[3:].split(':')[0] in used]


def main():
    target = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'auto.json')
    again = sys.argv[1] == MANUAL_ONLY
    if again:
        out = load(target)
    else:
        sced, downloads = sys.argv[1], sys.argv[2]
        out = {'assets': build_assets(sced), 'cards': build_cards(sced), 'scen': build_scenarios(downloads)}
    merge_manual(out, again)
    merge_layouts(out)
    merge_grids(out)
    merge_starts(out)
    merge_questions(out)
    merge_bags(out)
    merge_text_lines(out)
    merge_guide_starts(out)
    settle_order(out)
    drop_twice_asked(out)
    hoist_piles(out)
    seat_after_places(out)
    drop_settled_notes(out)
    with open(target, 'w', encoding='utf-8') as handle:
        json.dump(out, handle, ensure_ascii=False, separators=(',', ':'))
    print('cards', len(out['cards']), 'scen', len(out['scen']), 'assets', len(out['assets']), 'chaos', len(out['assets']['chaos']))


if __name__ == '__main__':
    main()
