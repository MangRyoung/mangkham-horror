"""커스텀 카드 제작기의 카드 틀 자료를 만든다: data/cardart.json + img/cardart/*.webp

쓰기: python -I tools/build_cardart.py <ArkhamCardEditor 의 templates 폴더> <PSD 폴더들의 부모(「캠페인 제작 관련」 · 「조사자 제작 관련」이 든 폴더)>

12-09 14:22 망령 「이거 참고해서 잘~ 다듬어가지고 커스텀 카드 제작기 기능도 추가해둬」: 망령 님이 준 카드 편집기(ArkhamCardEditor)의
종류별 template.json(PSD 레이어 나무)과 틀 그림(_assets)을 읽어, 화면(js/cardart.js)이 쓰는 꼴로 옮긴다.
 - 그림은 투명한 가장자리를 잘라 내고 SCALE 배로 줄여 webp 로(이름 = 내용 해시 — 같은 그림은 한 벌).
 - 레이어 이름(한국어)은 표 NAMES 로 카드 자료의 열쇠(faction_code · skill · 슬롯 글)로 바꾼다.
 - 글 레이어는 자리(bbox) · 크기 · 맞춤만 옮긴다. 글꼴 파일은 옮기지 않는다(상용 글꼴 — 화면은 공개 글꼴로 그린다).
조사자 틀 · 약점 적 틀은 아직 옮기지 않는다(TYPES 에 줄을 더하면 된다).

12-09 15:53 망령 「자」(조우 카드 틀 PSD — 적 · 음모 · 장소 · 주요사건 · 주요목적): 시나리오 카드의 틀은 PSD 를 바로 읽는다(표 PSD_TYPES, psd-tools 가 있어야 한다).
 - 틀 그림은 「틀」 묶음의 세트 아이콘 없는 것 하나, 피해 · 공포 점은 그림으로, 수치(전투 · 체력 · 장막 …)는 자리만 옮겨 화면이 글자로 그린다.
 - 글 자리는 PSD 의 글 레이어에서(크기 · 맞춤), 효과 글이 흐르는 네모(body)와 일러스트 창(화면의 ART_BOX)은 틀 그림을 보고 손으로 적었다.
"""

import hashlib
import json
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT_IMAGES = ROOT / "img" / "cardart"
OUT_JSON = ROOT / "data" / "cardart.json"
SCALE = 0.75
QUALITY = 86
# 틀 폴더 → 화면이 부르는 틀 이름
TYPES = {
    "자산": "asset",
    "이벤트": "event",
    "능력": "skill",
    "약점자산": "weak_asset",
    "약점이벤트": "weak_event",
    "약점 능력": "weak_skill",
    "약점음모": "weak_treachery",
}
FACTIONS = {"중립": "neutral", "생존자": "survivor", "신비주의자": "mystic", "무법자": "rogue", "탐구자": "seeker", "수호자": "guardian"}
SKILLS = {"만능": "wild", "민첩": "agility", "힘": "combat", "지식": "intellect", "의지": "willpower"}
# 슬롯 그림 이름 → 카드 자료의 슬롯 글
SLOTS = {"타로": "타로", "마법(2)": "마법 x2", "마법(1)": "마법", "손(2)": "손 x2", "손(1)": "손", "몸": "신체", "장신구": "액세서리", "조력자": "조력자"}
WEAK = {"기본약점": "basic", "약점": "weak"}
# 묶음 이름 → 화면이 부르는 묶음 이름
GROUPS = {"틀": "frame", "정신력": "sanity", "체력": "health", "레벨": "level", "비용": "cost", "1번 슬롯": "slot1", "2번 슬롯": "slot2"}
TEXTS = {"이름": "name", "보조이름": "subname", "특성": "traits", "효과": "text", "읽을거리": "flavor", "일러스트": "illustrator"}
SUBTITLE_WORD = "부제목"


def clean(name):
    """「생존자 부제목 툴」 같은 오타 · 꼬리말을 걷은 이름 조각들."""
    return name.replace("툴", "틀").replace("(우선체크)", "").split()


def frame_key(name):
    words = clean(name)
    owner = FACTIONS.get(words[0]) or WEAK.get(words[0])
    return owner + ("_sub" if SUBTITLE_WORD in words else "") if owner else None


def level_key(name):
    words = clean(name)
    if words[0].endswith("레벨") and words[0][0].isdigit():
        return "zero" if words[0][0] == "0" else "pip" + words[0][0]
    return "zero_" + FACTIONS[words[0]] if words[0] in FACTIONS else None


def icon_key(name):
    words = clean(name)
    if name in SKILLS:
        return SKILLS[name]
    owner = FACTIONS.get(words[0]) or WEAK.get(words[0])
    return "frame_" + owner if owner else None


KEYS = {
    "frame": frame_key,
    "level": level_key,
    "slot1": SLOTS.get,
    "slot2": SLOTS.get,
}


def group_name(name):
    if name.endswith("번 아이콘"):
        return "icon" + name[0]
    return GROUPS.get(name)


def child_key(group, name):
    if group.startswith("icon"):
        return icon_key(name)
    return KEYS.get(group, lambda value: value)(name)


class Images:
    """틀 그림을 잘라 줄여 webp 로 적는다. 같은 그림(원본 파일)은 한 번만."""

    def __init__(self):
        self.done = {}

    def put(self, source, left, top):
        """돌려주는 값: [파일 이름, x, y, 너비, 높이] — 자리와 크기는 원본(1000 폭) 좌표."""
        if source not in self.done:
            image = Image.open(source).convert("RGBA")
            box = image.getchannel("A").getbbox()
            if not box:
                self.done[source] = None
                return None
            cut = image.crop(box)
            small = cut.resize((max(1, round(cut.width * SCALE)), max(1, round(cut.height * SCALE))), Image.LANCZOS)
            name = hashlib.sha1(small.tobytes()).hexdigest()[:12] + ".webp"
            small.save(OUT_IMAGES / name, "WEBP", quality=QUALITY, method=6)
            self.done[source] = (name, box[0], box[1], cut.width, cut.height)
        found = self.done[source]
        if not found:
            return None
        name, offset_x, offset_y, width, height = found
        return [name, left + offset_x, top + offset_y, width, height]


def text_spot(layer):
    style = layer.get("style") or {}
    return {"box": layer["bbox"], "size": style.get("size", 30), "align": style.get("align", "left")}


def read_template(folder, images):
    template = json.loads((folder / "template.json").read_text(encoding="utf-8"))
    groups = {}
    texts = {}
    for layer in template["layers"]:
        children = layer.get("children") or []
        for child in children:
            if child.get("kind") == "type" and child["name"] in TEXTS:
                texts[TEXTS[child["name"]]] = text_spot(child)
        group = group_name(layer["name"])
        if not group:
            continue
        for child in children:
            key = child_key(group, child["name"])
            if not key or not child.get("png"):
                continue
            placed = images.put((folder / child["png"]).resolve(), child["bbox"][0], child["bbox"][1])
            if placed:
                groups.setdefault(group, {})[key] = placed
    canvas = template["canvas"]
    return {"canvas": [canvas["width"], canvas["height"]], "groups": groups, "texts": texts}


# ── PSD 를 바로 읽는 틀 ──
# 12-09 16:05 망령 「전부다」: 받은 PSD 를 모두 옮긴다 — 시나리오 카드(적 · 음모 · 장소 앞뒤 · 주요사건/목적 앞뒤 · 이야기 · 참조 · 열쇠),
# 약점 적, 시나리오 자산, 조사자 앞뒤, 장소 연결 기호.
# 틀 이름 → { file(PSD 폴더들의 부모에서), frame(「틀」 묶음에서 쓸 그림: 열쇠 → 레이어 이름 — frame_group 으로 묶음 이름을 바꾼다),
#            texts(글 레이어 이름 → 열쇠), numbers(수치 묶음 이름 → 카드 칸), pips(점 묶음 → 열쇠), sets(그림 묶음 이름 → [열쇠, 이름 바꿈 표]),
#            body(효과 글이 흐르는 네모 [x0, y0, x1, y1]), flavor(읽을거리를 따로 두는 네모 — 조사자 뒷면의 배경 이야기), symbols(장소 연결 기호를 옮길지),
#            digits(숫자 그림 묶음 이름 → 열쇠 — 조사자의 체력 · 정신력은 숫자 그림에 하트 · 뇌 그림이 같이 있어 그림째 옮긴다),
#            overlay([묶음 이름, 열쇠 → 레이어 이름] — 일러스트 위에 덮는 틀: 조사자 앞면의 윗줄), tokens(참조 카드의 혼돈 토큰 그림) }
CAMPAIGN = "캠페인 제작 관련/"
MAKER = "조사자 제작 관련/"
FACTION_FRAMES = {key: name for name, key in FACTIONS.items()}
ENEMY_PARTS = {
    "texts": {"이름": "name", "특성": "traits", "승점 표기": "victory", "일러스트": "illustrator"},
    "numbers": {"적 전투값": "enemy_fight", "적 체력": "health", "적 회피값": "enemy_evade"},
    "pips": {"피해값": "damage", "공포값": "horror"},
    "body": [110, 318, 890, 578],
}
THREAD_BACK = {"frame": {"plain": "아이콘 없음"}, "body": [300, 105, 1296, 900]}
TOKENS = {"해골": "skull", "추종자": "cultist", "석판": "tablet", "옛것": "elder_thing"}
PARALLEL_FRAMES = {key: name + "(평행)" for key, name in FACTION_FRAMES.items() if key != "neutral"}
INVESTIGATOR_FRONT = {
    "texts": {"조사자 이름": "name", "조사자 보조이름": "subname", "특성": "traits", "효과": "text", "고대표식 효과": "elder"},
    "numbers": {"의지": "skill_willpower", "지식": "skill_intellect", "힘": "skill_combat", "민첩": "skill_agility"},
    "digits": {"체력": "health", "정신력": "sanity"},
    "body": [805, 272, 1342, 800],
}
INVESTIGATOR_BACK = {
    "texts": {"조사자 이름": "name", "조사자 보조이름": "subname", "덱 크기": "text", "읽을거리": "flavor"},
    "body": [535, 200, 1338, 940],
    "flavor": [70, 640, 485, 950],
}
# 카드 더미의 뒷면 그림: 「뒷면 이미지」 폴더의 파일 → img/cardart/ 의 이름(화면 css 가 이 이름을 쓴다).
BACK_IMAGES = {"조우 뒷면.png": "back_encounter.webp", "조사자 뒷면.png": "back_player.webp"}
BACK_WIDTH = 360
PSD_TYPES = {
    "enemy": {"file": CAMPAIGN + "조우/적.psd", "frame": {"plain": "아이콘 없음"}, **ENEMY_PARTS},
    "weak_enemy": {"file": MAKER + "약점 카드/약점적.psd", "frame": {"weak": "약점 틀", "basic": "기본약점 틀"}, **ENEMY_PARTS},
    "treachery": {
        "file": CAMPAIGN + "조우/음모.psd",
        "frame": {"plain": "아이콘 없음"},
        "texts": {"이름": "name", "특성": "traits", "일러스트": "illustrator"},
        "body": [103, 965, 898, 1290],
    },
    "location": {
        "file": CAMPAIGN + "장소/공개 장소.psd",
        "frame": {"plain": "아이콘 없음", "plain_sub": "아이콘 없음 부제목"},
        "texts": {"이름": "name", "보조이름": "subname", "특성": "traits", "승점 표기": "victory", "일러스트": "illustrator"},
        "numbers": {"장소 장막값": "shroud", "장소 단서값": "clues"},
        "body": [60, 852, 945, 1165],
        "symbols": True,
    },
    "location_back": {
        "file": CAMPAIGN + "장소/미공개 장소.psd",
        "frame": {"plain": "아이콘 없음"},
        "texts": {"이름": "name", "특성": "traits", "일러스트": "illustrator"},
        "body": [70, 852, 940, 1050],
        "symbols": True,
    },
    "agenda": {
        "file": CAMPAIGN + "주요사건, 목적/주요사건_앞면.psd",
        "frame": {"plain": "아이콘 없음"},
        "texts": {"이름": "name", "주요사건": "kind", "주요사건 번호": "stage", "일러스트": "illustrator"},
        "numbers": {"파멸 한계값": "doom"},
        "body": [668, 262, 1372, 800],
    },
    "act": {
        "file": CAMPAIGN + "주요사건, 목적/주요목적_앞면.psd",
        "frame": {"plain": "아이콘 없음"},
        "texts": {"이름": "name", "주요목적": "kind", "주요목적 번호": "stage", "일러스트": "illustrator"},
        "numbers": {"단서 요구수량": "clues"},
        "body": [22, 262, 728, 800],
    },
    "agenda_back": {
        "file": CAMPAIGN + "주요사건, 목적/주요사건_뒷면.psd",
        "texts": {"이름": "name", "주요사건": "kind", "주요사건 번호": "stage"},
        **THREAD_BACK,
    },
    "act_back": {
        "file": CAMPAIGN + "주요사건, 목적/주요목적_뒷면.psd",
        "texts": {"이름": "name", "주요목적": "kind", "주요목적 번호": "stage"},
        **THREAD_BACK,
    },
    "story": {"file": CAMPAIGN + "기타/이야기 카드.psd", "frame": {"plain": "아이콘 없음"}, "texts": {"이름": "name"}, "body": [90, 285, 905, 1260]},
    "scenario": {
        "file": CAMPAIGN + "기타/참조카드.psd",
        "frame": {"plain": "아이콘 없음"},
        "texts": {"이름": "name", "쉬움 / 보통": "level"},
        "tokens": TOKENS,
        "body": [276, 400, 880, 1160],
    },
    "key": {
        "file": CAMPAIGN + "기타/열쇠.psd",
        "frame": {"plain": "열쇠 앞면"},
        "texts": {"이름": "name", "보조이름": "subname", "특성": "traits", "일러스트": "illustrator"},
        "body": [55, 884, 950, 1215],
    },
    "investigator": {
        "file": MAKER + "조사자 카드/조사자_앞면.psd",
        "frame": FACTION_FRAMES,
        "overlay": ["확장틀", {key: name + " 틀" for key, name in FACTION_FRAMES.items()}],
        **INVESTIGATOR_FRONT,
    },
    "investigator_back": {"file": MAKER + "조사자 카드/조사자_뒷면.psd", "frame_group": "역할군", "frame": FACTION_FRAMES, **INVESTIGATOR_BACK},
    "investigator_parallel": {
        "file": MAKER + "조사자 카드/조사자_평행_앞면.psd",
        "frame": PARALLEL_FRAMES,
        "overlay": ["확장틀", PARALLEL_FRAMES],
        **INVESTIGATOR_FRONT,
    },
    "investigator_parallel_back": {"file": MAKER + "조사자 카드/조사자_평행_뒷면.psd", "frame": PARALLEL_FRAMES, **INVESTIGATOR_BACK},
}
ALIGNS = {0: "left", 1: "right", 2: "center"}
BODY_SIZE = 33
# 장소 연결 기호: PSD 레이어 이름(기호 글자) → 화면이 쓰는 이름(공식 자료 SCED 의 이름에 맞춘다. 「(대체)」는 …Alt).
SYMBOLS = {
    "○": "Circle",
    "□": "Square",
    "△": "Triangle",
    "◇": "Diamond",
    "⏳": "Hourglass",
    "☾": "Crescent",
    "☽": "Moon",
    "☆": "Star",
    "♡": "Heart",
    "=": "SlantedEquals",
    "┼": "Plus",
    "┯": "Tee",
    "┻": "T",
    "×": "Cross",
    "＼": "Slash",
    "/": "DoubleSlash",
    "▽": "Tilde",
    "♠": "Spade",
    "☘": "Clover",
    "¿": "Apostrophe",
    "⛧": "Quote",
}
SYMBOL_ALT = "(대체)"
SYMBOL_SELF = "장소기호"
SYMBOL_BACKGROUND = "아이콘 배경"
SYMBOL_SLOT = "번 아이콘"


def symbol_key(name):
    words = name.split()
    base = SYMBOLS.get(words[0]) if words else None
    return base + ("Alt" if SYMBOL_ALT in name else "") if base else None


def psd_layers(node):
    """PSD 의 모든 레이어를 이름으로 찾기 쉽게 차례로(묶음 포함)."""
    for layer in node:
        yield layer
        if layer.is_group():
            yield from psd_layers(layer)


def psd_text_spot(layer):
    """글 레이어의 자리 · 크기 · 맞춤(틀 자료의 글 자리와 같은 꼴)."""
    run = layer.engine_dict["StyleRun"]["RunArray"][0]["StyleSheet"]["StyleSheetData"]
    paragraph = layer.engine_dict["ParagraphRun"]["RunArray"][0]["ParagraphSheet"]["Properties"]
    scale = abs(layer.transform[3]) or abs(layer.transform[1]) or 1
    return {
        "box": list(layer.bbox),
        "size": round(float(run.get("FontSize", 30)) * scale),
        "align": ALIGNS.get(int(paragraph.get("Justification", 0)), "left"),
    }


class LayerImages:
    """PSD 레이어 그림을 임시 PNG 로 꺼내 Images 와 같은 길로 적는다."""

    def __init__(self, shared, scratch):
        self.shared = shared
        self.scratch = scratch
        self.count = 0

    def put_layer(self, layer):
        """캔버스 밖으로 나간 부분은 잘라 낸다(조사자 틀은 캔버스보다 크게 그려져 있다)."""
        self.count += 1
        path = self.scratch / f"layer{self.count}.png"
        width, height = self.canvas
        left, top_edge = max(0, layer.left), max(0, layer.top)
        box = (left - layer.left, top_edge - layer.top, min(width, layer.right) - layer.left, min(height, layer.bottom) - layer.top)
        layer.topil().crop(box).save(path)
        return self.shared.put(path, left, top_edge)


def top(psd, name):
    return next(layer for layer in psd if layer.name == name)


def read_symbols(psd, images):
    """장소 기호: own(자기 기호 자리의 그림들 + 바탕), slots(연결 자리 1 ~ 6 의 그림들)."""
    own = {}
    for layer in top(psd, SYMBOL_SELF):
        key = "bg" if layer.name == SYMBOL_BACKGROUND else symbol_key(layer.name)
        if key:
            own[key] = images.put_layer(layer)
    slots = []
    for at in range(1, 7):
        slot = {}
        for layer in top(psd, f"{at}{SYMBOL_SLOT}"):
            key = symbol_key(layer.name)
            if key:
                slot[key] = images.put_layer(layer)
        slots.append(slot)
    return {"own": own, "slots": slots}


def read_psd(spec, folder, images):
    from psd_tools import PSDImage

    psd = PSDImage.open(folder / spec["file"])
    images.canvas = psd.size
    layers = list(psd_layers(psd))
    groups = {}
    frame = top(psd, spec.get("frame_group", "틀"))
    for key, name in spec["frame"].items():
        groups.setdefault("frame", {})[key] = images.put_layer(next(layer for layer in frame if layer.name == name))
    if spec.get("overlay"):
        group, names = spec["overlay"]
        for key, name in names.items():
            groups.setdefault("overlay", {})[key] = images.put_layer(next(layer for layer in top(psd, group) if layer.name == name))
    for name, key in spec.get("digits", {}).items():
        for digit in top(psd, name):
            groups.setdefault(key, {})[digit.name.strip()] = images.put_layer(digit)
    for name, key in spec.get("pips", {}).items():
        for pip in top(psd, name):
            groups.setdefault(key, {})[pip.name.strip()] = images.put_layer(pip)
    for name, key in spec.get("tokens", {}).items():
        groups.setdefault("tokens", {})[key] = images.put_layer(next(layer for layer in top(psd, name) if layer.kind != "type"))
    texts = {}
    for layer in layers:
        if layer.kind == "type" and layer.name in spec["texts"] and spec["texts"][layer.name] not in texts:
            texts[spec["texts"][layer.name]] = psd_text_spot(layer)
    numbers = {key: list(top(psd, name).bbox) for name, key in spec.get("numbers", {}).items()}
    template = {"canvas": list(psd.size), "groups": groups, "texts": texts, "numbers": numbers}
    if spec.get("body"):
        template["body"] = {"box": spec["body"], "size": BODY_SIZE}
    if spec.get("flavor"):
        template["body"]["flavor"] = spec["flavor"]
    if spec.get("symbols"):
        template["symbols"] = read_symbols(psd, images)
    return template


def read_psd_like_template(path, images):
    """편집기 틀과 같은 레이어 짜임의 PSD(시나리오 자산)를 read_template 과 같은 꼴로 읽는다."""
    from psd_tools import PSDImage

    psd = PSDImage.open(path)
    images.canvas = psd.size
    groups = {}
    texts = {}
    for layer in psd:
        if not layer.is_group():
            continue
        for child in layer:
            if child.kind == "type" and child.name in TEXTS:
                texts[TEXTS[child.name]] = psd_text_spot(child)
        group = group_name(layer.name)
        if not group:
            continue
        for child in layer:
            key = child_key(group, child.name)
            if key and child.kind != "type":
                placed = images.put_layer(child)
                if placed:
                    groups.setdefault(group, {})[key] = placed
    return {"canvas": list(psd.size), "groups": groups, "texts": texts}


def read_psd_types(folder, images):
    import tempfile

    with tempfile.TemporaryDirectory() as scratch:
        layer_images = LayerImages(images, Path(scratch))
        types = {name: read_psd(spec, folder, layer_images) for name, spec in PSD_TYPES.items()}
        types["story_asset"] = read_psd_like_template(folder / (CAMPAIGN + "플레이어 카드(캠페인)/시나리오 자산.psd"), layer_images)
        return types


def write_backs(folder):
    """카드 더미의 뒷면 그림(조우 · 조사자)을 작게 줄여 정해진 이름으로."""
    for source, name in BACK_IMAGES.items():
        with Image.open(folder / "뒷면 이미지" / source) as image:
            height = round(image.height * BACK_WIDTH / image.width)
            image.convert("RGB").resize((BACK_WIDTH, height), Image.LANCZOS).save(OUT_IMAGES / name, "WEBP", quality=QUALITY)


def main():
    if len(sys.argv) < 3:
        sys.exit("쓰기: python -I tools/build_cardart.py <templates 폴더> <PSD 폴더들의 부모> — 둘 다 있어야 틀이 빠지지 않는다.")
    templates = Path(sys.argv[1])
    OUT_IMAGES.mkdir(parents=True, exist_ok=True)
    for old in OUT_IMAGES.glob("*.webp"):
        old.unlink()
    images = Images()
    types = {name: read_template(templates / folder, images) for folder, name in TYPES.items()}
    types.update(read_psd_types(Path(sys.argv[2]), images))
    write_backs(Path(sys.argv[2]))
    OUT_JSON.write_text(json.dumps({"scale": SCALE, "types": types}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    total = sum(path.stat().st_size for path in OUT_IMAGES.glob("*.webp"))
    print(f"{len(types)} 틀 · 그림 {len(list(OUT_IMAGES.glob('*.webp')))}장 {total // 1024} KB · {OUT_JSON.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
