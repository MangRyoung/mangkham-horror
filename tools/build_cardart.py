"""커스텀 카드 제작기의 카드 틀 자료를 만든다: data/cardart.json + img/cardart/*.webp

쓰기: python -I tools/build_cardart.py <ArkhamCardEditor 의 templates 폴더>

12-09 14:22 망령 「이거 참고해서 잘~ 다듬어가지고 커스텀 카드 제작기 기능도 추가해둬」: 망령 님이 준 카드 편집기(ArkhamCardEditor)의
종류별 template.json(PSD 레이어 나무)과 틀 그림(_assets)을 읽어, 화면(js/cardart.js)이 쓰는 꼴로 옮긴다.
 - 그림은 투명한 가장자리를 잘라 내고 SCALE 배로 줄여 webp 로(이름 = 내용 해시 — 같은 그림은 한 벌).
 - 레이어 이름(한국어)은 표 NAMES 로 카드 자료의 열쇠(faction_code · skill · 슬롯 글)로 바꾼다.
 - 글 레이어는 자리(bbox) · 크기 · 맞춤만 옮긴다. 글꼴 파일은 옮기지 않는다(상용 글꼴 — 화면은 공개 글꼴로 그린다).
조사자 틀 · 약점 적 틀은 아직 옮기지 않는다(TYPES 에 줄을 더하면 된다).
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


def main():
    templates = Path(sys.argv[1])
    OUT_IMAGES.mkdir(parents=True, exist_ok=True)
    for old in OUT_IMAGES.glob("*.webp"):
        old.unlink()
    images = Images()
    types = {name: read_template(templates / folder, images) for folder, name in TYPES.items()}
    OUT_JSON.write_text(json.dumps({"scale": SCALE, "types": types}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    total = sum(path.stat().st_size for path in OUT_IMAGES.glob("*.webp"))
    print(f"{len(types)} 틀 · 그림 {len(list(OUT_IMAGES.glob('*.webp')))}장 {total // 1024} KB · {OUT_JSON.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
