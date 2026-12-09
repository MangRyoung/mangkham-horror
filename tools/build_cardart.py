"""커스텀 카드 제작기의 카드 틀 자료를 만든다: data/cardart.json + img/cardart/*.webp

쓰기: python -I tools/build_cardart.py <ArkhamCardEditor 의 templates 폴더> <「캠페인 제작 관련」 PSD 폴더>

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


# ── 시나리오 카드 틀(PSD) ──
# 틀 이름 → { file, frame(「틀」 묶음에서 쓸 그림들: 열쇠 → 레이어 이름), texts(글 레이어 이름 → 열쇠), numbers(수치 묶음 이름 → 열쇠),
#            pips(점 묶음 이름 → 열쇠), body(효과 글이 흐르는 네모 [x0, y0, x1, y1]) }
PSD_TYPES = {
    "enemy": {
        "file": "조우/적.psd",
        "frame": {"plain": "아이콘 없음"},
        "texts": {"이름": "name", "특성": "traits", "승점 표기": "victory", "일러스트": "illustrator"},
        "numbers": {"적 전투값": "enemy_fight", "적 체력": "health", "적 회피값": "enemy_evade"},
        "pips": {"피해값": "damage", "공포값": "horror"},
        "body": [110, 318, 890, 640],
    },
    "treachery": {
        "file": "조우/음모.psd",
        "frame": {"plain": "아이콘 없음"},
        "texts": {"이름": "name", "특성": "traits", "일러스트": "illustrator"},
        "body": [103, 965, 898, 1290],
    },
    "location": {
        "file": "장소/공개 장소.psd",
        "frame": {"plain": "아이콘 없음", "plain_sub": "아이콘 없음 부제목"},
        "texts": {"이름": "name", "보조이름": "subname", "특성": "traits", "승점 표기": "victory", "일러스트": "illustrator"},
        "numbers": {"장소 장막값": "shroud", "장소 단서값": "clues"},
        "body": [60, 852, 945, 1165],
    },
    "agenda": {
        "file": "주요사건, 목적/주요사건_앞면.psd",
        "frame": {"plain": "아이콘 없음"},
        "texts": {"이름": "name", "주요사건": "kind", "주요사건 번호": "stage", "일러스트": "illustrator"},
        "numbers": {"파멸 한계값": "doom"},
        "body": [668, 262, 1372, 800],
    },
    "act": {
        "file": "주요사건, 목적/주요목적_앞면.psd",
        "frame": {"plain": "아이콘 없음"},
        "texts": {"이름": "name", "주요목적": "kind", "주요목적 번호": "stage", "일러스트": "illustrator"},
        "numbers": {"단서 요구수량": "clues"},
        "body": [22, 262, 728, 800],
    },
}
ALIGNS = {0: "left", 1: "right", 2: "center"}
BODY_SIZE = 33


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
    scale = abs(layer.transform[3]) or 1
    return {
        "box": list(layer.bbox),
        "size": round(float(run.get("FontSize", 30)) * scale),
        "align": ALIGNS.get(int(paragraph.get("Justification", 0)), "left"),
    }


class LayerImages(Images):
    """PSD 레이어 그림을 임시 PNG 로 꺼내 Images 와 같은 길로 적는다."""

    def __init__(self, shared, scratch):
        self.shared = shared
        self.scratch = scratch
        self.count = 0

    def put_layer(self, layer):
        self.count += 1
        path = self.scratch / f"layer{self.count}.png"
        layer.topil().save(path)
        return self.shared.put(path, layer.left, layer.top)


def read_psd(spec, folder, images):
    from psd_tools import PSDImage

    psd = PSDImage.open(folder / spec["file"])
    layers = list(psd_layers(psd))
    groups = {}
    frame = next(layer for layer in psd if layer.name == "틀")
    for key, name in spec["frame"].items():
        groups.setdefault("frame", {})[key] = images.put_layer(next(layer for layer in frame if layer.name == name))
    for name, key in spec.get("pips", {}).items():
        group = next(layer for layer in psd if layer.name == name)
        for pip in group:
            groups.setdefault(key, {})[pip.name.strip()] = images.put_layer(pip)
    texts = {}
    for layer in layers:
        if layer.kind == "type" and layer.name in spec["texts"] and spec["texts"][layer.name] not in texts:
            texts[spec["texts"][layer.name]] = psd_text_spot(layer)
    numbers = {key: list(next(layer for layer in psd if layer.name == name).bbox) for name, key in spec.get("numbers", {}).items()}
    return {"canvas": list(psd.size), "groups": groups, "texts": texts, "numbers": numbers, "body": {"box": spec["body"], "size": BODY_SIZE}}


def read_psd_types(folder, images):
    import tempfile

    with tempfile.TemporaryDirectory() as scratch:
        layer_images = LayerImages(images, Path(scratch))
        return {name: read_psd(spec, folder, layer_images) for name, spec in PSD_TYPES.items()}


def main():
    if len(sys.argv) < 3:
        sys.exit("쓰기: python -I tools/build_cardart.py <templates 폴더> <「캠페인 제작 관련」 PSD 폴더> — 둘 다 있어야 틀이 빠지지 않는다.")
    templates = Path(sys.argv[1])
    OUT_IMAGES.mkdir(parents=True, exist_ok=True)
    for old in OUT_IMAGES.glob("*.webp"):
        old.unlink()
    images = Images()
    types = {name: read_template(templates / folder, images) for folder, name in TYPES.items()}
    types.update(read_psd_types(Path(sys.argv[2]), images))
    OUT_JSON.write_text(json.dumps({"scale": SCALE, "types": types}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    total = sum(path.stat().st_size for path in OUT_IMAGES.glob("*.webp"))
    print(f"{len(types)} 틀 · 그림 {len(list(OUT_IMAGES.glob('*.webp')))}장 {total // 1024} KB · {OUT_JSON.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
