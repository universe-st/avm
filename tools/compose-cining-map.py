#!/usr/bin/env python3
"""慈宁宫宫苑底图合成（纯 Pillow、确定性、无 AI 生成）。

读 C1 的 `src/map/rooms/ch01-cining.ts`：
  - `CINING_ROOM.ascii`（48×72 碰撞字符，用作「哪格能站 / 哪格是墙/水」）
  - `CINING_TERRAIN`（48×72 地表码，**只看这个决定地面材质**）
  - `CINING_TREES`（西院盛花、东院枯枝两株海棠 + 红绸落点；北庭无树、不画倒影）
  - `CINING_GATES`（门/桥/倒影动态格 → 静态底图只留门槛与断桥桩）
  - `CINING_POINTS`（四狮基座等）
  - `CINING_ZONES`（分区，用来判「院内」的假山/花障）
  - `CINING_WATERWORKS`（四狮水槽，C4 画）

没有 `CINING_TERRAIN` 时（仅本地预览，用 `--draft` 读 `.evidence/cining/C1/ascii.txt`）
按草稿 ASCII 做一个**临时**地表推断，只为提前看画面，不写进生成元数据。

输出
----
  public/assets/img/map/ch01/cining/terrain-0..7.webp   2×4 块，每块 1152×864（24×18 格 @48px）
  public/assets/img/map/ch01/cining/water-deco-*.webp   荷叶等水面装饰独立层（RGBA，仅非空分块）
  public/assets/img/map/ch01/cining/silk.webp            红绸摆尾 4 帧横排（每帧 36×34）
  src/world/cining-map.gen.ts                            运行时元数据（块/水面/树/红绸/落花）
  .tmp/cining-inspect/cining-full.png / cining-zoom-*.png 预览

素材是「正交俯视」：地砖/水面/瓦顶正交，朱墙立面只在南/东/西开口侧画窄条。
"""
from __future__ import annotations

import json
import math
import os
import re
import sys
from collections import deque
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

sys.path.insert(0, str(Path(__file__).resolve().parent))
import cining_art as A  # noqa: E402
import cining_soil as SO  # noqa: E402
from cining_art import P, rgba, rng_for, TILE  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
ROOM_TS = ROOT / "src" / "map" / "rooms" / "ch01-cining.ts"
DRAFT_ASCII = ROOT / ".evidence" / "cining" / "C1" / "ascii.txt"
OUT_DIR = ROOT / "public" / "assets" / "img" / "map" / "ch01" / "cining"
SLICES = ROOT / "assets-src" / "cining-polish" / "slices"
PREVIEW = ROOT / ".tmp" / "cining-inspect"
GEN_TS = ROOT / "src" / "world" / "cining-map.gen.ts"

COLS, ROWS = 48, 72
BLOCK_COLS, BLOCK_ROWS = 2, 4
BLOCK_W, BLOCK_H = 24, 18  # 每块 24×18 格 → 1152×864 px
S = TILE  # 源像素/格

# 美术切片名 → 运行时资源 key（与 src/assets/keys.ts / bundles.ts 同表）
STANDEE_KEY = {
    "tree-bloom": "img.map.ch01.cining.standee.treeBloom",
    "tree-bare": "img.map.ch01.cining.standee.treeBare",
    "peony-main": "img.map.ch01.cining.standee.peonyMain",
    "rockery": "img.map.ch01.cining.standee.rockery",
    "lantern": "img.map.ch01.cining.standee.lantern",
    "reeds": "img.map.ch01.cining.standee.reeds",
    "hosta": "img.map.ch01.cining.standee.hosta",
    "hedge-h": "img.map.ch01.cining.standee.hedgeH",
    "peony-pink": "img.map.ch01.cining.standee.peonyPink",
    "peony-white": "img.map.ch01.cining.standee.peonyWhite",
    # 2027-01-01 两宫补景轮：通用补景立物（新 5 张读 cining slices；stone-bench/flowerpot 复用坤宁宫 webp）
    "stone-bench": "img.map.ch01.cining.standee.stoneBench",
    "flowerpot": "img.map.ch01.cining.standee.flowerpot",
    "stone-table": "img.map.ch01.cining.standee.stoneTable",
    "bronze-vat": "img.map.ch01.cining.standee.bronzeVat",
    "flower-cluster-pink": "img.map.ch01.cining.standee.flowerClusterPink",
    "flower-cluster-iris": "img.map.ch01.cining.standee.flowerClusterIris",
    "stone-spire": "img.map.ch01.cining.standee.stoneSpire",
}
# 2026-12-20 邮件 270：石灯显示宽高减半（原 164×280 → 82×140 设计 px）。
# 值为「相对默认 2× 显示的倍率」：0.5 = 按源图自然尺寸 1× 显示（素材文件仍为 82×140，不重切、不重生成）；
# 立物的显示占位、alpha 探针包围盒与底图接触影都只读这一张表。
STANDEE_DISPLAY_FACTOR = {
    "lantern": 0.5,
}
# 2027-01-01 两宫补景轮：显式显示尺寸表（设计 px w,h）。列在这里的 kind 不走「源片 ×2」，
# add_standee 的 alpha 探针按 (w/2, h/2) 源 px 重采样、输出 w/h 即设计显示尺寸。
# - stone-bench 复用坤宁宫 webp（源 320×146）显示 160×73（0.5×）；
# - flowerpot 复用坤宁宫 webp（源 136×124）显示 160×146（非整数倍）；
# - 新 5 种 slices 为显示尺寸的一半（2× 显示）：stone-table 72×54→144×108、bronze-vat 78×78→156×156、
#   flower-cluster-pink 64×50→128×100、flower-cluster-iris 58×46→116×92、stone-spire 46×68→92×136。
PROP_DISPLAY_SIZE = {
    "stone-bench": (160, 73),
    "flowerpot": (160, 146),
    "stone-table": (144, 108),
    "bronze-vat": (156, 156),
    "flower-cluster-pink": (128, 100),
    "flower-cluster-iris": (116, 92),
    "stone-spire": (92, 136),
}
# 通用补景立物：CINING_PROPS 里这些 kind 走「锚格底边中心」统一摆放（lantern 仍走 5f 既有根脚逻辑）。
GENERIC_PROP_KINDS = (
    "stone-bench", "flowerpot", "stone-table", "bronze-vat",
    "flower-cluster-pink", "flower-cluster-iris", "stone-spire",
)
# 克制接触影（源 px 半径 rx/ry + alpha）：按显示宽度收敛，落点在锚格底边上方 2px。
GENERIC_PROP_SHADOW = {
    "stone-bench": (40.0, 9.0, 84),
    "flowerpot": (30.0, 10.0, 86),
    "stone-table": (30.0, 10.0, 84),
    "bronze-vat": (31.0, 11.0, 88),
    "flower-cluster-pink": (27.0, 8.0, 70),
    "flower-cluster-iris": (25.0, 8.0, 70),
    "stone-spire": (17.0, 7.0, 78),
}
# 复用坤宁宫 webp 的立物（同文件、不同 bundle key）：sprite() 从这里读，不走 cining slices。
KUNNING_STANDEES = ROOT / "public" / "assets" / "img" / "map" / "ch01" / "kunning" / "standees"
SPRITE_FALLBACK_PATH = {
    "stone-bench": KUNNING_STANDEES / "stone-bench.webp",
    "flowerpot": KUNNING_STANDEES / "flowerpot.webp",
}
_SPRITE_CACHE: dict[str, Image.Image] = {}


def sprite(name: str) -> Image.Image:
    if name not in _SPRITE_CACHE:
        path = SPRITE_FALLBACK_PATH.get(name, SLICES / f"{name}.png")
        _SPRITE_CACHE[name] = Image.open(path).convert("RGBA")
    return _SPRITE_CACHE[name]

# ------------------------------------------------------------------ 解析 C1


def _bracket_block(text: str, start: int, open_ch: str, close_ch: str) -> str:
    depth = 0
    i = start
    in_str: str | None = None
    while i < len(text):
        ch = text[i]
        if in_str:
            if ch == "\\":
                i += 2
                continue
            if ch == in_str:
                in_str = None
        elif ch in "'\"`":
            in_str = ch
        elif ch == open_ch:
            depth += 1
        elif ch == close_ch:
            depth -= 1
            if depth == 0:
                return text[start:i + 1]
        i += 1
    raise ValueError(f"unbalanced {open_ch}{close_ch}")


def grab_array(text: str, name: str) -> list[str]:
    m = re.search(rf"export const {name}\b[^=]*=\s*\[", text)
    if not m:
        return []
    start = m.end() - 1
    block = _bracket_block(text, start, "[", "]")
    # 只取行字符串（48 字符那种）或普通字符串
    return re.findall(r"'([^']*)'|\"([^\"]*)\"|`([^`]*)`", block) and [
        a or b or c for a, b, c in re.findall(r"'([^']*)'|\"([^\"]*)\"|`([^`]*)`", block)
    ]


def grab_object(text: str, name: str) -> str:
    m = re.search(rf"export const {name}\b[^=]*=\s*\{{", text)
    if not m:
        return ""
    start = m.end() - 1
    return _bracket_block(text, start, "{", "}")


def grab_objects(text: str, name: str) -> list[str]:
    arr = grab_array_raw(text, name)
    if not arr:
        return []
    return re.findall(r"\{[^{}]*\}", arr)


def grab_array_raw(text: str, name: str) -> str:
    m = re.search(rf"export const {name}\b[^=]*=\s*\[", text)
    if not m:
        return ""
    start = m.end() - 1
    return _bracket_block(text, start, "[", "]")


def parse_room(text: str) -> dict:
    ascii_rows = [s for s in grab_array(text, "CINING_ROOM_ASCII") if len(s) == COLS]
    if not ascii_rows:
        ascii_rows = [s for s in grab_array(text, "CINING_ROOM") if len(s) == COLS]
    terrain_rows = [s for s in grab_array(text, "CINING_TERRAIN") if len(s) == COLS]
    trees = []
    for obj in grab_objects(text, "CINING_TREES"):
        mid = re.search(r"id:\s*'([^']+)'", obj)
        mat = re.search(r"at:\s*\[\s*(\d+)\s*,\s*(\d+)\s*\]", obj)
        mst = re.search(r"state:\s*'([^']+)'", obj)
        if mid and mat and mst:
            trees.append({"id": mid.group(1), "at": [int(mat.group(1)), int(mat.group(2))], "state": mst.group(1)})
    zones = []
    for obj in grab_objects(text, "CINING_ZONES"):
        mid = re.search(r"id:\s*'([^']+)'", obj)
        mti = re.search(r"title:\s*'([^']+)'", obj)
        mre = re.search(r"rect:\s*\[\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\]", obj)
        if mid and mre:
            zones.append({"id": mid.group(1), "title": mti.group(1) if mti else mid.group(1),
                          "rect": [int(mre.group(i)) for i in range(1, 5)]})
    gates: dict[str, list[tuple[int, int]]] = {}
    gobj = grab_object(text, "CINING_GATES")
    for key in ("westDoor", "eastDoor", "westBridge", "eastBridge", "latch", "northGate", "northArch", "reflection"):
        m = re.search(rf"{key}:\s*\[", gobj)
        if not m:
            continue
        start = m.end() - 1
        block = _bracket_block(gobj, start, "[", "]")
        cells = []
        for a, b in re.findall(r"(\d+)\s*,\s*(\d+)", block):
            cells.append((int(a), int(b)))
        gates[key] = cells
    points: dict = {}
    pobj = grab_object(text, "CINING_POINTS")
    for key in ("mirror", "echo", "lock", "westBridge", "eastBridge", "northGate", "exit", "keyFallback"):
        m = re.search(rf"{key}:\s*\[\s*(\d+)\s*,\s*(\d+)\s*\]", pobj)
        if m:
            points[key] = [int(m.group(1)), int(m.group(2))]
    lions: list[list[int]] = []
    m = re.search(r"lions:\s*\[", pobj)
    if m:
        start = m.end() - 1
        block = _bracket_block(pobj, start, "[", "]")
        for a, b in re.findall(r"\[\s*(\d+)\s*,\s*(\d+)\s*\]", block):
            lions.append([int(a), int(b)])
    points["lions"] = lions
    props = []
    for obj in grab_objects(text, "CINING_PROPS"):
        mk = re.search(r"kind:\s*'([^']+)'", obj)
        ma = re.search(r"at:\s*\[\s*(\d+)\s*,\s*(\d+)\s*\]", obj)
        if mk and ma:
            props.append({"kind": mk.group(1), "at": [int(ma.group(1)), int(ma.group(2))]})
    waterworks = []
    for obj in grab_objects(text, "CINING_WATERWORKS"):
        mf = re.search(r"from:\s*(\d+)", obj)
        mt = re.search(r"to:\s*(\d+)", obj)
        if mf and mt:
            tiles = [(int(a), int(b)) for a, b in re.findall(r"\[\s*(\d+)\s*,\s*(\d+)\s*\]", obj)]
            waterworks.append({"from": int(mf.group(1)), "to": int(mt.group(1)), "tiles": tiles})
    return {
        "ascii": ascii_rows, "terrain": terrain_rows, "trees": trees, "zones": zones,
        "gates": gates, "points": points, "waterworks": waterworks, "props": props,
    }


def draft_data() -> dict:
    """仅本地预览：从 C1 草稿 ASCII 推断临时地表。"""
    raw = DRAFT_ASCII.read_text()
    rows = re.findall(r"'([^']{48})'", raw)
    assert len(rows) == ROWS, f"draft rows: {len(rows)}"
    grid = [list(line) for line in rows]
    # 找水面：'o' 连通块 >= 20 格
    seen = set()
    water = set()
    for r in range(ROWS):
        for c in range(COLS):
            if grid[r][c] != 'o' or (c, r) in seen:
                continue
            comp = []
            stack = [(c, r)]
            seen.add((c, r))
            while stack:
                x, y = stack.pop()
                comp.append((x, y))
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    n = (x + dx, y + dy)
                    if 0 <= n[0] < COLS and 0 <= n[1] < ROWS and n not in seen and grid[n[1]][n[0]] == 'o':
                        seen.add(n)
                        stack.append(n)
            if len(comp) >= 20:
                water.update(comp)
    zones = [
        {"id": "southLane", "title": "南夹道", "rect": [8, 60, 40, 70]},
        {"id": "southBank", "title": "南岸", "rect": [18, 48, 30, 57]},
        {"id": "pond", "title": "断桥池", "rect": [11, 39, 37, 47]},
        {"id": "westGarden", "title": "西花院", "rect": [4, 48, 15, 57]},
        {"id": "eastGarden", "title": "东石院", "rect": [33, 48, 43, 57]},
        {"id": "frontCourt", "title": "前庭", "rect": [8, 31, 40, 35]},
        {"id": "lionCourt", "title": "四狮水庭", "rect": [17, 17, 31, 28]},
        {"id": "westCorridor", "title": "西廊", "rect": [4, 17, 14, 35]},
        {"id": "eastCorridor", "title": "东廊", "rect": [34, 17, 43, 35]},
        {"id": "northLane", "title": "北夹道", "rect": [14, 9, 34, 13]},
        {"id": "backLane", "title": "殿后夹道", "rect": [9, 5, 39, 7]},
        {"id": "exit", "title": "往坤宁宫", "rect": [27, 4, 29, 4]},
    ]

    def zone_of(c, r):
        for z in zones:
            c0, r0, c1, r1 = z["rect"]
            if c0 <= c <= c1 and r0 <= r <= r1:
                return z["id"]
        return None

    terrain = []
    for r in range(ROWS):
        line = ""
        for c in range(COLS):
            ch = grid[r][c]
            z = zone_of(c, r)
            if ch == '#':
                line += 'x'
            elif (c, r) in water:
                line += 'w'
            elif ch in ('=',):
                line += 'd'
            elif ch == '~':
                line += 'g'
            else:
                # 主路：轴线 / 南夹道 / 前庭 / 廊下
                if z in ('westCorridor', 'eastCorridor'):
                    line += 'm'
                elif z in ('frontCourt', 'lionCourt'):
                    line += 't' if 21 <= c <= 27 else 's'
                elif r >= 58 and z == 'southLane':
                    line += 'f' if (14 <= c <= 21 and r >= 62) or (28 <= c <= 34 and r >= 62) else 's'
                elif z == 'pond' and ch == '.':
                    line += 's'
                elif z in ('westGarden',) and (c + r) % 3 == 0:
                    line += 'f'
                elif z in ('northLane', 'backLane', 'exit'):
                    line += 't' if abs(c - 28) <= 5 else 'o'
                elif z in ('westGarden', 'eastGarden'):
                    line += 'o'
                elif z == 'southBank':
                    line += 's' if 21 <= c <= 27 else ('f' if c < 21 else 'o')
                else:
                    line += 's'
        terrain.append(line)
    return {
        "ascii": rows, "terrain": terrain, "trees": [
            {"id": "tree.west", "at": [9, 55], "state": "bloom"},
            {"id": "tree.east", "at": [42, 56], "state": "bare"},
        ],
        "zones": zones,
        "gates": {
            "westDoor": [(11, 47), (12, 47), (13, 47)],
            "eastDoor": [(35, 47), (36, 47), (37, 47)],
            "westBridge": [(16, 43), (17, 43), (18, 43), (19, 43), (20, 43), (21, 43), (22, 43)],
            "eastBridge": [(26, 43), (27, 43), (28, 43), (29, 43), (30, 43), (31, 43), (32, 43)],
            "latch": [(23, 38), (24, 38), (25, 38)],
            "northGate": [(23, 14), (24, 14), (25, 14)],
            "reflection": [(21, 47), (22, 47), (26, 47), (27, 47)],
        },
        "points": {"lions": [[20, 19], [28, 19], [28, 27], [20, 27]]},
        "waterworks": [],
    }


# ------------------------------------------------------------------ 绘制


def save_webp_atomic(img: Image.Image, path: Path, **kwargs) -> None:
    """先写临时文件再原子替换：合成中途不会留下 0 字节或半截的正式贴片。"""
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    img.save(tmp, "WEBP", **kwargs)
    os.replace(tmp, path)


def zone_of(zones: list[dict], c: int, r: int) -> dict | None:
    for z in zones:
        c0, r0, c1, r1 = z["rect"]
        if c0 <= c <= c1 and r0 <= r <= r1:
            return z
    return None


def biggest_components(cells: set[tuple[int, int]], min_size: int = 1) -> list[set[tuple[int, int]]]:
    seen: set[tuple[int, int]] = set()
    out: list[set[tuple[int, int]]] = []
    for cell in sorted(cells):
        if cell in seen:
            continue
        comp = {cell}
        seen.add(cell)
        stack = [cell]
        while stack:
            x, y = stack.pop()
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                n = (x + dx, y + dy)
                if n in cells and n not in seen:
                    seen.add(n)
                    comp.add(n)
                    stack.append(n)
        if len(comp) >= min_size:
            out.append(comp)
    return out


def main() -> None:
    draft = "--draft" in sys.argv or not ROOM_TS.exists()
    if draft:
        data = draft_data()
        print("[cining] DRAFT mode: provisional terrain from .evidence/cining/C1/ascii.txt (not final)")
    else:
        text = ROOM_TS.read_text()
        data = parse_room(text)
        if len(data["ascii"]) != ROWS or not data["terrain"] or len(data["terrain"]) != ROWS:
            print(f"[cining] C1 file present but terrain incomplete (ascii={len(data['ascii'])}, terrain={len(data['terrain'])}); falling back to draft")
            data = draft_data()
            draft = True

    rows: list[str] = data["ascii"]
    terrain: list[str] = data["terrain"]
    zones = data["zones"]
    trees = data["trees"]
    points = data["points"]
    gates = data["gates"]
    props = data.get("props", [])
    prop_kind = {tuple(p["at"]): p["kind"] for p in props}
    rock_cells = {cell for cell, kind in prop_kind.items() if kind == "rock"}
    planter_cells = {cell for cell, kind in prop_kind.items() if kind == "planter"}
    lowwall_cells = {cell for cell, kind in prop_kind.items() if kind == "lowwall"}
    lantern_cells = {cell for cell, kind in prop_kind.items() if kind == "lantern"}
    assert len(rows) == ROWS and all(len(r) == COLS for r in rows), "ascii must be 48x72"
    assert len(terrain) == ROWS and all(len(r) == COLS for r in terrain), "terrain must be 48x72"

    img = Image.new("RGBA", (COLS * S, ROWS * S), rgba(P["stone"]))
    # 2026-12-20 邮件 268：荷叶不再烘进地形底图（那样会永远在锦鲤下面），
    # 改烘到同尺寸透明 deco 层，运行时叠在「锦鲤 + 半透明水面」之上、桥面/角色/白雾之下。
    deco_img = Image.new("RGBA", img.size, (0, 0, 0, 0))

    def cell_xy(c: int, r: int) -> tuple[int, int]:
        return c * S, r * S

    standees: list[dict] = []
    standee_dedupe: set[tuple[str, int, int]] = set()

    def add_standee(name: str, x_src: float, y_src: float, *, flip: bool = False,
                    size: tuple[int, int] | None = None) -> dict:
        """登记一个立物（源图坐标：根底锚点）；自动计算不透明覆盖格权重供白雾/遮挡用。

        默认显示尺寸 = 源图自然像素 ×2（设计 px）；STANDEE_DISPLAY_FACTOR 里的例外（石灯 0.5）
        先按倍率缩小 alpha 占位再算探针，x/y 根底锚点与 col/row 锚定格保持不变。
        size=(w,h) 显式给出显示设计 px（两宫补景轮的石凳/花盆/石桌/铜缸/低矮花丛/石笋）：
        探针 alpha 按显示尺寸的一半（源 px）重采样，输出 w/h 即显式显示尺寸。
        """
        sp = sprite(name)
        key = (name, int(round(x_src)), int(round(y_src)))
        if key in standee_dedupe:
            return next(s for s in standees if (s["_name"], s["_xs"], s["_ys"]) == (name, int(round(x_src)), int(round(y_src))))
        standee_dedupe.add(key)
        alpha_src = sp.getchannel("A")
        if flip:
            alpha_src = alpha_src.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        aw, ah = alpha_src.size
        if size is not None:
            w_disp, h_disp = int(size[0]), int(size[1])
            aw = max(1, int(round(w_disp / 2)))
            ah = max(1, int(round(h_disp / 2)))
            alpha_src = alpha_src.resize((aw, ah), Image.LANCZOS)
        else:
            factor = STANDEE_DISPLAY_FACTOR.get(name, 1.0)
            if factor != 1.0:
                aw = max(1, int(round(aw * factor)))
                ah = max(1, int(round(ah * factor)))
                alpha_src = alpha_src.resize((aw, ah), Image.LANCZOS)
            w_disp, h_disp = aw * 2, ah * 2
        left, top = x_src - aw / 2, y_src - ah
        import numpy as _np
        am = _np.array(alpha_src)
        probes: list[dict] = []
        for rr in range(max(0, int(top // S)), min(ROWS - 1, int((y_src - 1) // S)) + 1):
            for cc in range(max(0, int(left // S)), min(COLS - 1, int((left + aw - 1) // S)) + 1):
                lx0 = max(0, int(round(cc * S - left)))
                lx1 = min(aw, int(round((cc + 1) * S - left)))
                ly0 = max(0, int(round(rr * S - top)))
                ly1 = min(ah, int(round((rr + 1) * S - top)))
                if lx1 <= lx0 or ly1 <= ly0:
                    continue
                cell = am[ly0:ly1, lx0:lx1]
                wgt = float((cell > 24).sum()) / float(S * S)
                if wgt >= 0.05:
                    probes.append({"col": cc, "row": rr, "weight": round(min(1.5, wgt), 3)})
        probes.sort(key=lambda p: p["weight"], reverse=True)
        probes = probes[:36]
        anchor_col = min(COLS - 1, max(0, int(x_src // S)))
        anchor_row = min(ROWS - 1, max(0, int((y_src - 1) // S)))
        rec = {
            "_name": name, "_xs": int(round(x_src)), "_ys": int(round(y_src)),
            "name": name, "key": STANDEE_KEY[name],
            "x": int(round(x_src * 2)), "y": int(round(y_src * 2)),
            "w": w_disp, "h": h_disp,
            "col": anchor_col, "row": anchor_row,
            "flip": bool(flip),
            "probes": [{"col": p["col"], "row": p["row"], "weight": p["weight"]} for p in probes],
        }
        standees.append(rec)
        return rec

    def bake_sprite(name: str, x_src: float, y_src: float, *, width: int | None = None,
                    flip: bool = False, tint: tuple[int, int, int] | None = None, alpha: int = 255,
                    target: Image.Image | None = None) -> None:
        """把透明小贴片烘进目标层（默认底图，根底锚点）；荷叶走独立水面装饰层，落瓣堆仍烘底图。"""
        sp = sprite(name)
        if width is not None and width != sp.width:
            sp = sp.resize((width, max(1, round(sp.height * width / sp.width))), Image.LANCZOS)
        if flip:
            sp = sp.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        if tint is not None:
            t = Image.new("RGBA", sp.size, (*tint, 255))
            a = sp.getchannel("A")
            sp = Image.blend(t, sp, 0.6)
            sp.putalpha(a)
        if alpha < 255:
            a = sp.getchannel("A").point(lambda v: int(v * alpha / 255))
            sp.putalpha(a)
        (target if target is not None else img).alpha_composite(
            sp, (int(round(x_src - sp.width / 2)), int(round(y_src - sp.height)))
        )

    walls: set[tuple[int, int]] = set()
    water: set[tuple[int, int]] = set()
    bridge_cells: set[tuple[int, int]] = set()
    door_cells: set[tuple[int, int]] = set()
    grass_cells: set[tuple[int, int]] = set()
    for r in range(ROWS):
        for c in range(COLS):
            t = terrain[r][c]
            ch = rows[r][c]
            if (t == 'x' or ch == '#') and (c, r) not in rock_cells and (c, r) not in planter_cells:
                walls.add((c, r))
            elif t in ('w', 'b'):
                water.add((c, r))
                if t == 'b' or (c, r) in set(gates.get("westBridge", []) + gates.get("eastBridge", [])):
                    bridge_cells.add((c, r))
            if t == 'd' or ch == '=':
                door_cells.add((c, r))
            if t == 'g':
                grass_cells.add((c, r))

    # 桥格按「断桥」画：水面 + 残桩（C4 的桥面盖在上面）
    for key in ("westBridge", "eastBridge"):
        for cell in gates.get(key, []):
            if 0 <= cell[0] < COLS and 0 <= cell[1] < ROWS and rows[cell[1]][cell[0]] != '#':
                water.add(cell)
                bridge_cells.add(cell)

    # 小墙体（不贴边、≤24 格、完全在院落内部）是院里的花池/树池围石，不是宫墙：
    # 从 walls 里取出，地面改铺旧砖，装饰阶段画成带石沿的花池。
    bed_cells: set[tuple[int, int]] = set()
    for comp in biggest_components(walls, min_size=1):
        if len(comp) > 24:
            continue
        if any(c in (0, COLS - 1) or r in (0, ROWS - 1) for c, r in comp):
            continue
        minx = min(c for c, _ in comp); maxx = max(c for c, _ in comp)
        minr = min(r for _, r in comp); maxr = max(r for _, r in comp)
        if maxx - minx > 7 or maxr - minr > 7:
            continue
        bed_cells |= comp
    walls -= bed_cells
    raised_cells = rock_cells | planter_cells | bed_cells

    # ---- 1) 地面逐格
    for r in range(ROWS):
        for c in range(COLS):
            if (c, r) in walls or (c, r) in water:
                continue
            t = terrain[r][c]
            if (c, r) in raised_cells:
                t = 'o'
            x, y = cell_xy(c, r)
            seed = 1000 + r * 97 + c * 31
            tile = A.ground_tile(t if t in 'sotgfmdb' else 's', c, r, seed)
            img.alpha_composite(tile, (x, y))

    # ---- 2) 地面细节：路缘、苔、落花带、草花
    rng = rng_for(20261219, 1)
    decal = Image.new("RGBA", img.size, (0, 0, 0, 0))
    dd = ImageDraw.Draw(decal)
    for r in range(ROWS):
        for c in range(COLS):
            if (c, r) in walls or (c, r) in water:
                continue
            t = terrain[r][c]
            x, y = cell_xy(c, r)
            if t == 's':
                # 主路贴着草/花径的边：草丛探头
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    nc, nr = c + dx, r + dy
                    if 0 <= nc < COLS and 0 <= nr < ROWS and terrain[nr][nc] in ('g', 'f'):
                        for _ in range(4):
                            if dx == 1:
                                bx, by = x + S - 2, y + rng.randrange(2, S)
                            elif dx == -1:
                                bx, by = x + 2, y + rng.randrange(2, S)
                            elif dy == 1:
                                bx, by = x + rng.randrange(2, S), y + S - 2
                            else:
                                bx, by = x + rng.randrange(2, S), y + 2
                            dd.line((bx, by, bx + rng.randrange(-2, 3), by - rng.randrange(2, 5)), fill=rgba(P["grass"], rng.randrange(140, 220)))
                # 苔斑
                if rng.random() < 0.35:
                    gx, gy = x + rng.randrange(4, S - 14), y + rng.randrange(4, S - 8)
                    dd.ellipse((gx, gy, gx + rng.randrange(6, 16), gy + rng.randrange(3, 7)), fill=rgba(P["moss"], rng.randrange(40, 95)))
                if rng.random() < 0.22:
                    # 落瓣
                    for _ in range(rng.randrange(2, 6)):
                        px, py = x + rng.randrange(2, S - 4), y + rng.randrange(2, S - 4)
                        color = rng.choice([P["blossom"], P["blossom_light"], P["peony_light"], P["blossom_white"]])
                        dd.ellipse((px, py, px + rng.randrange(2, 5), py + rng.randrange(1, 3)), fill=rgba(color, rng.randrange(130, 220)))
            elif t == 'f':
                # 花径上更密的落瓣
                for _ in range(rng.randrange(3, 9)):
                    px, py = x + rng.randrange(2, S - 5), y + rng.randrange(2, S - 4)
                    color = rng.choice([P["blossom"], P["blossom_light"], P["peony_light"], P["peony"], P["blossom_white"]])
                    dd.ellipse((px, py, px + rng.randrange(2, 5), py + rng.randrange(1, 4)), fill=rgba(color, rng.randrange(150, 235)))
            elif t == 'o':
                if rng.random() < 0.3:
                    gx, gy = x + rng.randrange(2, S - 16), y + rng.randrange(2, S - 8)
                    dd.ellipse((gx, gy, gx + rng.randrange(8, 18), gy + rng.randrange(3, 7)), fill=rgba(P["moss"], rng.randrange(45, 110)))
                if rng.random() < 0.18:
                    px, py = x + rng.randrange(2, S - 6), y + rng.randrange(2, S - 6)
                    dd.ellipse((px, py, px + rng.randrange(3, 6), py + rng.randrange(2, 4)), fill=rgba(P["blossom_light"], rng.randrange(120, 200)))
            elif t == 'g':
                # 草上野花 / 落叶
                for _ in range(rng.randrange(0, 3)):
                    px, py = x + rng.randrange(3, S - 4), y + rng.randrange(3, S - 4)
                    color = rng.choice([P["blossom_white"], (228, 206, 122), P["peony_light"], P["leaf_light"]])
                    dd.ellipse((px, py, px + rng.randrange(2, 4), py + rng.randrange(1, 3)), fill=rgba(color, rng.randrange(170, 230)))
            elif t == 't':
                if rng.random() < 0.3:
                    gx, gy = x + rng.randrange(2, S - 16), y + rng.randrange(2, S - 8)
                    dd.ellipse((gx, gy, gx + rng.randrange(6, 15), gy + rng.randrange(3, 6)), fill=rgba(P["moss"], rng.randrange(40, 90)))
                for _ in range(rng.randrange(0, 4)):
                    px, py = x + rng.randrange(2, S - 6), y + rng.randrange(2, S - 6)
                    color = rng.choice([P["blossom_light"], P["blossom"], P["peony_light"]])
                    dd.ellipse((px, py, px + rng.randrange(2, 4), py + rng.randrange(1, 3)), fill=rgba(color, rng.randrange(100, 190)))
                if rng.random() < 0.25:
                    cx0, cy0 = x + rng.randrange(6, S - 18), y + rng.randrange(4, S - 10)
                    dd.arc((cx0, cy0, cx0 + rng.randrange(8, 16), cy0 + rng.randrange(5, 10)), 190, 350, fill=rgba(P["terrace_light"], 120), width=1)
            elif t == 'm':
                # 西廊/东廊地面：每四行隔一段刻一枚团花纹，竖向错开
                if r % 4 == 0 and (c + r // 4) % 2 == 0:
                    cx0, cy0 = x + S / 2, y + S / 2
                    dd.ellipse((cx0 - 13, cy0 - 13, cx0 + 13, cy0 + 13), outline=rgba(P["corridor_light"], 140), width=2)
                    dd.ellipse((cx0 - 7, cy0 - 7, cx0 + 7, cy0 + 7), outline=rgba(P["corridor_light"], 110), width=1)
                    for k in range(4):
                        a = math.pi / 4 + k * math.pi / 2
                        dd.ellipse((cx0 + math.cos(a) * 10 - 2.4, cy0 + math.sin(a) * 10 - 2.4, cx0 + math.cos(a) * 10 + 2.4, cy0 + math.sin(a) * 10 + 2.4), fill=rgba(P["corridor_light"], 120))
                if rng.random() < 0.4:
                    px, py = x + rng.randrange(2, S - 6), y + rng.randrange(2, S - 6)
                    dd.ellipse((px, py, px + rng.randrange(2, 4), py + rng.randrange(1, 3)), fill=rgba(P["blossom_light"], rng.randrange(90, 170)))
                if rng.random() < 0.25:
                    gx, gy = x + rng.randrange(2, S - 16), y + rng.randrange(2, S - 8)
                    dd.ellipse((gx, gy, gx + rng.randrange(6, 12), gy + rng.randrange(2, 5)), fill=rgba(P["moss"], rng.randrange(36, 80)))
    img.alpha_composite(decal)

    # ---- 3) 水面区域 + 池岸 + 断桥桩
    #    把水面拆成连通块，逐块画（避免跨区大 BFS 把别处水连成一片）
    for comp in biggest_components(water):
        A.draw_water_region(img, comp, S)
        A.draw_bank_edges(img, comp, S)
    A.draw_bridge_stubs(img, bridge_cells, S, water=water, walls=walls)
    # 荷叶/莲苞（水面贴饰）：2026-12-20 邮件 268 从底图拆到独立透明水面装饰层（deco_img），
    # 运行时盖在锦鲤与半透明水面之上；位置/尺寸仍与旧版底图烘焙完全一致。
    lotus_clusters: list[dict] = []
    lotus_sprite = sprite("lotus")
    for (lx, ly, lw) in [
        (18.0 * S, 41.7 * S, 126), (21.2 * S, 46.2 * S, 112),
        (28.0 * S, 41.7 * S, 126), (31.1 * S, 46.2 * S, 112),
        (23.4 * S, 24.5 * S, 104), (26.5 * S, 22.9 * S, 96),
    ]:
        if 0 <= lx < COLS * S and 0 <= ly < ROWS * S and water:
            cell = (int(lx // S), int((ly - 4) // S))
            if cell in water:
                bake_sprite("lotus", lx, ly, width=lw, target=deco_img)
                lh = round(lotus_sprite.height * lw / lotus_sprite.width)
                lotus_clusters.append({
                    "x": int(round(lx * 2)), "y": int(round(ly * 2)),
                    "w": lw * 2, "h": lh * 2,
                    "col": cell[0], "row": cell[1],
                })

    if "--debug-art" in sys.argv:
        img.convert("RGB").crop((14*S,37*S,24*S,49*S)).save(PREVIEW / "dbg-after-water.png")
    # ---- 4) 墙体（门洞与门槛格留空）
    skip_walls = set(door_cells)
    for key in ("latch", "northGate", "northArch", "westDoor", "eastDoor"):
        skip_walls.update(gates.get(key, []))
    # 厚墙内部（离任何非墙格 >2 格）：画深青瓦海，金瓦只留在贴着院落的墙带
    solid_walls = walls - skip_walls
    dist_wall: dict[tuple[int, int], int] = {}
    q = deque()
    # 从所有「非墙格」向内传播
    for (c, r) in solid_walls:
        if any((c + dc, r + dr) not in solid_walls for dc, dr in ((1, 0), (-1, 0), (0, 1), (0, -1))):
            dist_wall[(c, r)] = 1
            q.append((c, r))
    while q:
        c, r = q.popleft()
        nd = dist_wall[(c, r)] + 1
        for dc, dr in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            n = (c + dc, r + dr)
            if n in solid_walls and n not in dist_wall:
                dist_wall[n] = nd
                q.append(n)
    deep_walls = {cell for cell, dd in dist_wall.items() if dd >= 3}

    # ---- 4a) 四狮基座：圆形石台 + 回纹圈（狮身由 C4 画）——必须先于墙体烘焙（邮件 uid=283 根因）
    # 石台椭圆 cx±42 / cy-30..cy+34（源 px = 2 设计 px；直径 168，下缘 +68 设计 px）。
    # 南侧两尊石狮在 row 27：石台下缘溢进 row 28 的墙格（SE 狮 [28,27] → 墙格 [27,28]/[28,28]）。
    # 旧版把这一段放在 draw_walls 之后（5a），墙格里的金瓦屋檐被石台像素盖住；
    # 邮件 uid=277 的 overhead 从同一张底图裁帧重绘墙格时又原样把石台画回屋檐上面，
    # 于是「石狮底座压住屋檐」在纵深顺序完全正确的情况下依旧复现。
    # 先画地面石台、后画墙：墙格内是干净的屋檐像素，运行时由 overhead 格
    # （ciningOverheadDepth(bottomY)，见 src/world/cining-overhead.ts）把屋檐盖到石狮/立物前面。
    for (c, r) in sorted({tuple(p) for p in points.get("lions", [])}):
        cx, cy = c * S + S / 2, r * S + S / 2
        A.draw_contact_shadow(img, cx, cy + 6, 38, 22, alpha=110)
        d = ImageDraw.Draw(img)
        d.ellipse((cx - 42, cy - 30, cx + 42, cy + 34), fill=rgba(P["white_stone"]))
        d.ellipse((cx - 42, cy - 30, cx + 42, cy + 34), outline=rgba(P["plinth"]), width=4)
        d.ellipse((cx - 34, cy - 23, cx + 34, cy + 27), fill=rgba(P["terrace"]))
        d.ellipse((cx - 34, cy - 23, cx + 34, cy + 27), outline=rgba(P["terrace_light"], 190), width=2)
        for k in range(8):
            a = math.tau * k / 8
            d.ellipse((cx + math.cos(a) * 26 - 3, cy + 2 + math.sin(a) * 20 - 2, cx + math.cos(a) * 26 + 3, cy + 2 + math.sin(a) * 20 + 2), fill=rgba(P["gold"], 200))
        d.ellipse((cx - 14, cy - 8, cx + 14, cy + 12), fill=rgba(P["white_stone_light"], 220))

    A.draw_walls(img, walls, S, doors=skip_walls, deep=deep_walls)

    # ---- 4b) 高处屋檐/墙体的 y-sort 元数据（邮件 uid=277 第 5 条）
    # draw_walls 实际画到的墙体格（walls − skip_walls）按行切成连续段；运行时从同一张底图纹理
    # 裁出该段像素（源 48px/格），按底缘 y 走 characterDepth 重绘到角色纵深带（见 src/world/cining-overhead.ts）。
    # 这样立物/角色/石狮（1000–1900）与屋檐在同一张纵深表里比较，不会再把底座压在屋檐上。
    painted_walls = walls - skip_walls
    overhead_runs: list[dict] = []
    # 同一列范围的连续墙行段向下合并成更高矩形（同底图块内），减少运行期 Image 数。
    active_overhead: dict[tuple[int, int, int], dict] = {}
    for r in range(ROWS):
        seen_keys: set[tuple[int, int, int]] = set()
        c = 0
        while c < COLS:
            if (c, r) not in painted_walls:
                c += 1
                continue
            c0 = c
            while c < COLS and (c, r) in painted_walls:
                c += 1
            c1 = c  # exclusive
            # 连续段可能跨底图块（每块 BLOCK_W=24 列 × BLOCK_H=18 行）：按块边界切开，保证每帧只在单张纹理内。
            # 注意 BLOCK_COLS/BLOCK_ROWS 是「块的列数/行数」（2×4），每块的格数是 BLOCK_W/BLOCK_H。
            for block_start in range((c0 // BLOCK_W) * BLOCK_W, c1, BLOCK_W):
                bc0 = max(c0, block_start)
                bc1 = min(c1, block_start + BLOCK_W)
                if bc1 <= bc0:
                    continue
                block_index = (r // BLOCK_H) * BLOCK_COLS + (bc0 // BLOCK_W)
                run_key = (block_index, bc0, bc1)
                seen_keys.add(run_key)
                if run_key in active_overhead:
                    active_overhead[run_key]["sh"] += S
                    active_overhead[run_key]["h"] += S * 2
                    active_overhead[run_key]["bottomY"] = (r + 1) * S * 2
                    continue
                block_col = (bc0 // BLOCK_W) * BLOCK_W
                block_row = (r // BLOCK_H) * BLOCK_H
                active_overhead[run_key] = {
                    "index": block_index,
                    "key": f"img.map.ch01.cining.terrain{block_index}",
                    "sx": (bc0 - block_col) * S,
                    "sy": (r - block_row) * S,
                    "sw": (bc1 - bc0) * S,
                    "sh": S,
                    "x": bc0 * S * 2,
                    "y": r * S * 2,
                    "w": (bc1 - bc0) * S * 2,
                    "h": S * 2,
                    "col": bc0,
                    "row": r,
                    "cols": bc1 - bc0,
                    "bottomY": (r + 1) * S * 2,
                }
        for run_key in [k for k in active_overhead if k not in seen_keys]:
            overhead_runs.append(active_overhead.pop(run_key))
    overhead_runs.extend(active_overhead.values())
    overhead_runs.sort(key=lambda o: (o["row"], o["col"]))

    if "--debug-art" in sys.argv:
        img.convert("RGB").crop((14*S,37*S,24*S,49*S)).save(PREVIEW / "dbg-after-walls.png")
    # 门洞位置补门槛石（动态门扇由 C4 画）
    gate_door_cells = set()
    for key in ("latch", "northGate", "northArch", "westDoor", "eastDoor"):
        gate_door_cells.update(gates.get(key, []))
    for (c, r) in sorted(gate_door_cells):
        if 0 <= c < COLS and 0 <= r < ROWS:
            x, y = cell_xy(c, r)
            # 门洞底下是廊下/石面：铺一块门槛石
            tile = A.threshold_tile(5000 + r * 97 + c * 31)
            img.alpha_composite(tile, (x, y))

    # ---- 5) 装饰：按分区与对象类型 ----
    # 收集被 ASCII 'o' 挡住但又不是水的格子（矮座/花坛/树座/石座/柱础）
    low_obstacles: set[tuple[int, int]] = set()
    for r in range(ROWS):
        for c in range(COLS):
            if rows[r][c] == 'o' and (c, r) not in water and (c, r) not in walls:
                low_obstacles.add((c, r))
    for key in ("reflection",):
        for cell in gates.get(key, []):
            low_obstacles.discard(cell)

    tree_cells = {tuple(t["at"]): t for t in trees}

    def center(c: int, r: int) -> tuple[float, float]:
        return c * S + S / 2, r * S + S / 2

    # 先铺「大的」：树 / 假山 —— 再铺小的花 / 草 / 灯
    silk_anchors: list[dict] = []

    if "--debug-art" in sys.argv:
        img.convert("RGB").crop((14*S,37*S,24*S,49*S)).save(PREVIEW / "dbg-after-threshold.png")
    # 5a) 四狮基座（圆形石台 + 回纹圈）已在 4a 先于 draw_walls 烘焙（邮件 uid=283）：
    # 墙格里的屋檐像素必须干净，不能被石台溢出覆盖，否则 overhead 裁帧会把石台画回屋檐上面。

    # 5b) 东院叠石（CINING_PROPS kind=rock；不是墙、不金瓦）
    for comp in biggest_components(rock_cells, min_size=1):
        xs = sorted(c for c, _ in comp); ys = sorted(r for _, r in comp)
        minx, maxx, miny, maxy = min(xs), max(xs), min(ys), max(ys)
        cx = (minx + maxx + 1) / 2 * S
        cy = (maxy + 1) * S - 10
        h = (maxy - miny + 1) * S
        A.draw_contact_shadow(img, cx, cy + 2, (maxx - minx + 1) * S * 0.42, 22, alpha=100)
        # 叠石主体改为独立立物（随脚底 y 与角色前后遮挡）；底图只留苔脚与柔影
        add_standee("rockery", cx - 2, cy - 4)
        A.draw_contact_shadow(img, cx + 8, cy + 6, 70, 22, alpha=58)
        # 石脚苔与落瓣
        dr = ImageDraw.Draw(img)
        rngr = rng_for(4400, len(comp))
        for _ in range(12):
            px, py = cx + rngr.uniform(-(maxx - minx + 1) * S * 0.4, (maxx - minx + 1) * S * 0.4), cy + rngr.uniform(-6, 10)
            dr.ellipse((px, py, px + rngr.uniform(8, 18), py + rngr.uniform(3, 6)), fill=rgba(P["moss"], 140))

    # ---- 花坛摆花 / 床面装饰 / 沿口落瓣 / 花坛角玉簪（2027-01-01 两宫补景轮）----
    # 摆花：每坛按 bbox 显式给 (cols, rows) 目标——单排长坛铺满、2×2 与 2×4 两排错落、6×3 大坛三排交错；
    # 未列入的花坛按面积/形状回退。牡丹仍只种在花坛土面（根格在 `o`/`#` 花坛内，5k 兜底检查）。
    FLOWER_VARIANTS = ["peony-pink", "peony-main", "peony-white"]
    FLOWER_BED_GRID = {
        (11, 7, 18, 7): (13, 1),   # 北庭西 8×1 长坛 10 → 13
        (34, 7, 37, 7): (7, 1),    # 北庭东 4×1 长坛 5 → 7
        (14, 47, 15, 47): (3, 1),  # 西花门北 2×1 2 → 3
        (33, 47, 34, 47): (3, 1),  # 东花门北 2×1 2 → 3
        (16, 48, 17, 51): (2, 4),  # 西长坛 2×4 5 → 8（两列排满）
        (31, 48, 32, 51): (2, 4),  # 东长坛 2×4 5 → 8
        (11, 33, 12, 34): (2, 2),  # 南露台西 2×2 2 → 4（上下两排错落）
        (36, 33, 37, 34): (2, 2),  # 南露台东 2×2 2 → 4
        (6, 51, 7, 51): (3, 1),    # 西花院 2×1 2 → 3
        (20, 52, 21, 53): (2, 2),  # 南岸西 2×2 2 → 4
        (27, 52, 28, 53): (2, 2),  # 南岸东 2×2 2 → 4
        (14, 63, 19, 65): (5, 3),  # 南夹道西大坛 6×3 12 → 15
        (29, 63, 34, 65): (5, 3),  # 南夹道东大坛 6×3 12 → 15
    }
    # 低矮花丛（第二阶段的 flower-cluster-pink / flower-cluster-iris）：8 个花坛前排低处各补 1 丛，粉/蓝紫交替；
    # 值 = (立物名, 土面宽度比例) —— 根底锚在土面下沿（根格仍在花坛 `o`/`#` 内）。
    CLUSTER_BEDS = {
        (11, 7, 18, 7): ("flower-cluster-pink", 0.50),
        (34, 7, 37, 7): ("flower-cluster-iris", 0.50),
        (16, 48, 17, 51): ("flower-cluster-iris", 0.28),
        (31, 48, 32, 51): ("flower-cluster-pink", 0.28),
        (11, 33, 12, 34): ("flower-cluster-pink", 0.50),
        (20, 52, 21, 53): ("flower-cluster-iris", 0.50),
        (14, 63, 19, 65): ("flower-cluster-pink", 0.42),
        (29, 63, 34, 65): ("flower-cluster-iris", 0.60),
    }
    # 花坛角玉簪叶团（现有素材）：北庭西长坛两端 + 南夹道两条大坛四角。
    HOSTA_BEDS = {
        (11, 7, 18, 7): (0.10, 0.90),
        (14, 63, 19, 65): (0.10, 0.90),
        (29, 63, 34, 65): (0.10, 0.90),
    }
    flower_state = {"n": 0}
    flower_beds_meta: list[dict] = []

    def _next_flower_variant() -> str:
        v = FLOWER_VARIANTS[flower_state["n"] % len(FLOWER_VARIANTS)]
        flower_state["n"] += 1
        return v

    def _plant_bed_flowers(minx: int, miny: int, maxx: int, maxy: int,
                           soil_rect: tuple[float, float, float, float]) -> int:
        """在土面内错落摆牡丹（cols×rows 网格，奇数行半格横向错落）；返回株数。"""
        x0, y0, x1, y1 = soil_rect
        bw, bh = x1 - x0, y1 - y0
        grid = FLOWER_BED_GRID.get((minx, miny, maxx, maxy))
        if grid is None:
            cols = max(1, int(round(bw / 30)))
            rows = 1 if bh < 70 else max(2, int(round(bh / 42)))
        else:
            cols, rows = grid
        rl = rng_for(260_000 + minx * 31 + miny * 97 + maxx * 7 + maxy * 13, 5)
        step_x = bw / cols
        top_pad, bot_pad = 10.0, 2.0
        if rows == 1:
            ys = [y1 - bot_pad]
        else:
            span = (y1 - bot_pad) - (y0 + top_pad)
            ys = [y0 + top_pad + j * span / (rows - 1) for j in range(rows)]
        placed = 0
        for j, fy in enumerate(ys):
            shift = 0.5 if (rows > 1 and j % 2 == 1) else 0.0
            for i in range(cols):
                fx = x0 + (i + 0.5 + shift) * step_x + rl.uniform(-2.2, 2.2)
                fx = min(x1 - 2.0, max(x0 + 2.0, fx))
                yy = min(y1 - 1.0, max(y0 + 2.0, fy + rl.uniform(-2.4, 2.4)))
                add_standee(_next_flower_variant(), fx, yy)
                placed += 1
        # 低矮花丛（第二阶段新立物）：补在土面下沿，粉/蓝紫交替
        spec = CLUSTER_BEDS.get((minx, miny, maxx, maxy))
        if spec is not None:
            cname, frac = spec
            cx2, cy2 = x0 + frac * bw, y1 - 1.0
            A.draw_contact_shadow(img, cx2, cy2 - 1.0, 27.0, 8.0, alpha=70)
            add_standee(cname, cx2, cy2, size=PROP_DISPLAY_SIZE[cname])
        # 花坛角玉簪叶团（现有素材 hosta）：根格仍在花坛内
        hf = HOSTA_BEDS.get((minx, miny, maxx, maxy))
        if hf is not None:
            for k, frac in enumerate(hf):
                hx = x0 + frac * bw
                hy = y1 - 1.0 + (0.0 if k == 0 else 2.0)
                A.draw_contact_shadow(img, hx, hy - 2.0, 34.0, 9.0, alpha=66)
                add_standee("hosta", hx, hy)
        flower_beds_meta.append({"minx": minx, "miny": miny, "maxx": maxx, "maxy": maxy,
                                 "cols": cols, "rows": rows, "peony": placed,
                                 "cluster": spec[0] if spec else None})
        return placed

    def _bed_layer_draw(soil_rect: tuple[float, float, float, float], fn) -> None:
        """在土面小画布上画（RGBA 叠加），裁到土面矩形内再 alpha_composite 回底图。"""
        sx0, sy0, sx1, sy1 = (int(round(v)) for v in soil_rect)
        w, h = max(1, sx1 - sx0 + 1), max(1, sy1 - sy0 + 1)
        layer = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        fn(ImageDraw.Draw(layer), w, h)
        img.alpha_composite(layer, (sx0, sy0))

    def _decorate_bed_surface(soil_rect: tuple[float, float, float, float], seed: int) -> None:
        """两宫补景轮：土面绘制后再加苔点 / 小落瓣 / 小石子 / 细叶（确定性 rng、克制，不出土面）。"""
        rd = rng_for(seed, 11)

        def paint(dd2: ImageDraw.ImageDraw, w: int, h: int) -> None:
            for _ in range(rd.randint(3, 5)):
                mx = rd.uniform(4, max(4.5, w - 16))
                my = rd.uniform(4, max(4.5, h - 10))
                dd2.ellipse((mx, my, mx + rd.uniform(6, 13), my + rd.uniform(2.5, 5)),
                            fill=rgba(P["moss"], rd.randint(46, 86)))
            for _ in range(rd.randint(2, 3)):
                px2 = rd.uniform(4, max(4.5, w - 11))
                py2 = rd.uniform(4, max(4.5, h - 8))
                rw = rd.uniform(2.0, 3.4)
                dd2.ellipse((px2, py2, px2 + rw * 2, py2 + rw * 1.3), fill=rgba(P["stone_light"], rd.randint(150, 205)))
                dd2.ellipse((px2 + 0.6, py2 + 0.4, px2 + rw * 1.2, py2 + rw * 0.7), fill=rgba(P["white_stone_light"], rd.randint(140, 190)))
            for _ in range(rd.randint(4, 8)):
                lx = rd.uniform(4, max(4.5, w - 9))
                ly = rd.uniform(4, max(4.5, h - 7))
                ang = rd.uniform(0, math.tau)
                ll, lw = rd.uniform(3.2, 6.0), rd.uniform(1.2, 2.2)
                dx, dy = math.cos(ang) * ll, math.sin(ang) * ll
                if rd.random() < 0.55:
                    col = rd.choice([P["blossom"], P["blossom_light"], P["peony_light"], P["blossom_white"]])
                    ex, ey = abs(dx * 0.5) + lw, abs(dy * 0.5) + lw * 0.7
                    dd2.ellipse((lx - ex, ly - ey, lx + ex, ly + ey),
                                fill=rgba(col, rd.randint(170, 225)))
                else:
                    dd2.line((lx - dx, ly - dy, lx + dx, ly + dy),
                             fill=rgba(rd.choice([P["leaf_light"], P["grass"]]), rd.randint(150, 200)), width=1)

        _bed_layer_draw(soil_rect, paint)

    def _scatter_rim_petals(bx0: float, by0: float, bx1: float, by1: float, seed: int) -> None:
        """花坛外沿铺地落瓣：每坛 6–12 片，落在石沿外侧（下沿 / 左右沿）的铺地上，确定性 rng。"""
        rp = rng_for(seed, 13)
        count = rp.randint(6, 12)
        lx0, ly0 = max(0, int(bx0) - 14), max(0, int(by0) - 2)
        lx1, ly1 = min(COLS * S, int(bx1) + 14), min(ROWS * S, int(by1) + 12)
        layer = Image.new("RGBA", (max(1, lx1 - lx0), max(1, ly1 - ly0)), (0, 0, 0, 0))
        dd3 = ImageDraw.Draw(layer)
        for k in range(count):
            side = k % 3  # 0 下沿 / 1 左沿 / 2 右沿（上沿多贴墙/墙根，不落）
            if side == 0:
                px3 = rp.uniform(bx0 - 4, bx1 + 2)
                py3 = rp.uniform(by1 + 3, by1 + 10)
            elif side == 1:
                px3 = rp.uniform(bx0 - 10, bx0 - 3)
                py3 = rp.uniform(by0 + 6, by1 - 4)
            else:
                px3 = rp.uniform(bx1 + 3, bx1 + 10)
                py3 = rp.uniform(by0 + 6, by1 - 4)
            col = rp.choice([P["blossom"], P["blossom_light"], P["peony_light"], P["peony"], P["blossom_white"]])
            ax, ay = px3 - lx0, py3 - ly0
            dd3.ellipse((ax, ay, ax + rp.uniform(2.0, 4.6), ay + rp.uniform(1.2, 2.6)),
                        fill=rgba(col, rp.randint(150, 225)))
        img.alpha_composite(layer, (lx0, ly0))

    # 5c) 花池 / 树池（小墙体围石 + 被挡住的 planter）：抬高的石沿 + 土 + 牡丹
    planter_rest = set(planter_cells)
    bed_member: set[tuple[int, int]] = set()
    for comp in biggest_components(bed_cells, min_size=1):
        comp = set(comp)
        # 吸收紧邻的 blocked planter 格
        changed = True
        while changed:
            changed = False
            for pc in list(planter_rest):
                if any((pc[0] + dx, pc[1] + dy) in comp for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                    comp.add(pc); planter_rest.discard(pc); changed = True
        bed_member |= comp
        xs = [c for c, _ in comp]; ys = [r for _, r in comp]
        minx, maxx, miny, maxy = min(xs), max(xs), min(ys), max(ys)
        bx0, by0 = min(xs) * S, min(ys) * S
        bx1, by1 = (max(xs) + 1) * S, (max(ys) + 1) * S
        cx, cy = (bx0 + bx1) / 2, (by0 + by1) / 2
        A.draw_contact_shadow(img, cx, by1 - 10, (bx1 - bx0) / 2 - 4, 18, alpha=96)
        d = ImageDraw.Draw(img)
        d.rounded_rectangle((bx0 - 2, by0 - 2, bx1 + 2, by1 + 2), radius=10, fill=rgba(P["white_stone"]))
        d.rounded_rectangle((bx0 - 2, by0 - 2, bx1 + 2, by1 + 2), radius=10, outline=rgba(P["plinth"]), width=4)
        d.line((bx0 + 6, by0 + 1, bx1 - 6, by0 + 1), fill=rgba(P["white_stone_light"], 190), width=2)
        # 2026-12-20 邮件 261：花池/树池土面不再是平涂灰褐。
        # 范围仍是原圆角矩形 (bx0+8, by0+9, bx1-8, by1-8, r=7)，只换填充：
        # 无缝程序土纹（腐殖土干湿色块/团粒/砂砾/卵石/碎叶/细枝）+ 沿边遮蔽与湿痕苔点
        # + 模糊软植被暗影（裁进土面；旧写法是直接往 RGBA 画布填不透明深绿椭圆，把土面盖成一块纯色）。
        # 牡丹改独立立物（石沿/土面留底图，花丛随 y 排序）；树池由树本体占据，不排牡丹
        bw, bh = bx1 - bx0, by1 - by0
        has_tree = any(min(xs) <= tc <= max(xs) and min(ys) <= tr <= max(ys) for (tc, tr) in tree_cells)
        soil_rect = (bx0 + 8, by0 + 9, bx1 - 8, by1 - 8)
        sw = soil_rect[2] - soil_rect[0] + 1
        SO.paint_soil_bed(
            img, soil_rect, 7,
            seed=261_000 + minx * 31 + miny * 97,
            # 与原植被暗影同一位置/大小（椭圆 (bx0+12, cy-2)-(bx1-12, cy+bh*0.28)），换成高斯软影
            shade=(sw / 2 - 0.5, bh * 0.64 - 10.0, max(6.0, sw / 2 - 4.5), max(3.0, bh * 0.14 + 1.0), 92),
        )
        if not has_tree:
            # 2027-01-01 两宫补景轮：按坛形错落多排摆花（牡丹 2×2/2×4 两列多排、长坛铺满、大坛三排交错），
            # 花坛角玉簪叶团与低矮花丛（二阶段）也在同一函数内补种（根格仍在花坛 `o`/`#` 内）。
            _plant_bed_flowers(minx, miny, maxx, maxy, soil_rect)
            # 床面装饰：苔点 / 小落瓣 / 小石子 / 细叶（只落在土面内）；外沿铺地落瓣每坛 6–12 片。
            _decorate_bed_surface(soil_rect, 261_000 + minx * 31 + miny * 97)
            _scatter_rim_petals(bx0, by0, bx1, by1, 261_200 + minx * 31 + miny * 97)

    # 5d) 其余被挡住的 planter（南岸 / 前庭 / 西院花台）：石沿花坛，按连通块成组
    for comp in biggest_components(planter_rest, min_size=1):
        cells_sorted = sorted(comp)
        xs = [c for c, _ in comp]; ys = [r for _, r in comp]
        minx, maxx, miny, maxy = min(xs), max(xs), min(ys), max(ys)
        bx0, by0 = minx * S, miny * S
        bw, bh = (maxx - minx + 1) * S, (maxy - miny + 1) * S
        # 2026-12-20 修 5d 的 by1：旧代码误用 5c 循环残留的 by1，把南岸/前庭/西院花坛的花
        # 全堆到北墙最后一块花池（row 7）上，自己的花坛反而空着。
        by1 = by0 + bh
        cx, cy = bx0 + bw / 2, by0 + bh / 2
        A.draw_contact_shadow(img, cx, by0 + bh - 6, bw / 2 + 2, 12, alpha=90)
        d = ImageDraw.Draw(img)
        d.rounded_rectangle((bx0 + 1, by0 + 1, bx0 + bw - 2, by0 + bh - 2), radius=9, fill=rgba(P["white_stone"]))
        d.rounded_rectangle((bx0 + 1, by0 + 1, bx0 + bw - 2, by0 + bh - 2), radius=9, outline=rgba(P["plinth"]), width=3)
        d.line((bx0 + 6, by0 + 4, bx0 + bw - 7, by0 + 4), fill=rgba(P["white_stone_light"], 190), width=2)
        # 2026-12-20 邮件 261：土面换无缝程序土纹 + 沿边遮蔽/湿痕苔点 + 模糊软植被暗影。
        # 范围仍是原圆角矩形 (bx0+7, by0+7, bx0+bw-8, by0+bh-8, r=6)，石沿/碰撞/摆花都不动。
        # 独立牡丹立物（大花坛错落排两排）
        soil_rect = (bx0 + 7, by0 + 7, bx0 + bw - 8, by0 + bh - 8)
        sw = soil_rect[2] - soil_rect[0] + 1
        SO.paint_soil_bed(
            img, soil_rect, 6,
            seed=261_500 + minx * 31 + miny * 97,
            # 与原植被暗影同一位置/大小（椭圆 (bx0+10, cy-4)-(bx0+bw-10, cy+bh*0.3)），换成高斯软影
            shade=(sw / 2, bh * 0.65 - 9.0, max(6.0, sw / 2 - 3.0), max(3.0, bh * 0.15 + 2.0), 92),
        )
        # 2027-01-01 两宫补景轮：与 5c 同一套错落多排摆花（2×2 坛改上下两排、6×3 大坛三排交错、
        # 不再全压在下沿）；床面装饰 + 外沿铺地落瓣。
        _plant_bed_flowers(minx, miny, maxx, maxy, soil_rect)
        _decorate_bed_surface(soil_rect, 261_500 + minx * 31 + miny * 97)
        _scatter_rim_petals(bx0, by0, bx1, by1, 261_700 + minx * 31 + miny * 97)

    # 5e) 矮墙（CINING_PROPS kind=lowwall）：西院花障（绿篱 + 攀花）。
    # 东院白石栏 + 望柱已按 2026-12-20 邮件 259 整体删除：与周围场景透视/比例不协调，
    # 其 lowwall 道具与 8 个 `o` 挡路格一并移除（改回可走石面），这里不再生成任何石栏立物。
    for comp in biggest_components(lowwall_cells, min_size=1):
        cells_sorted = sorted(comp)
        xs = [c for c, _ in comp]; ys = [r for _, r in comp]
        minx, maxx, miny, maxy = min(xs), max(xs), min(ys), max(ys)
        z = zone_of(zones, minx, miny)
        title = z["title"] if z else ""
        bx0, by0 = minx * S, miny * S
        bw, bh = (maxx - minx + 1) * S, (maxy - miny + 1) * S
        A.draw_contact_shadow(img, bx0 + bw / 2, by0 + bh + 2, bw / 2 + 8, 24, alpha=96)
        A.draw_contact_shadow(img, bx0 + bw / 2 + 6, by0 + bh - 4, bw / 2 - 4, 18, alpha=64)
        if "西" not in title:
            continue
        # 西院花障：矮绿篱横段 + 转角（独立立物，底图只留地面柔影）
        add_standee("hedge-h", bx0 + bw / 2 - 4, by0 + bh + 4)
        add_standee("hosta", bx0 + bw / 2 + 16, by0 + bh - 2)

    # 5f) 石灯（lantern）。残碑立物已按 2026-12-20 邮件 258 整体删除：
    # 石碑与宫苑氛围、人物比例都不合（用户实机图「很突兀」），这里不再生成、不再发布贴图。

    for (c, r) in sorted(lantern_cells):
        cx, cy = center(c, r)
        # 2026-12-20 邮件 270：石灯显示宽高减半，底图里的根脚接触影同比减半（x/y 锚点 cy+34 不动）。
        lantern_factor = STANDEE_DISPLAY_FACTOR["lantern"]
        A.draw_contact_shadow(img, cx + 4 * lantern_factor, cy + 34, 26 * lantern_factor, 10 * lantern_factor, alpha=88)
        add_standee("lantern", cx, cy + 34)

    # 5f2) 通用补景立物（2027-01-01 两宫补景轮）：CINING_PROPS 里的石凳 / 花盆 / 石桌 / 青铜水缸 /
    # 小石笋（低矮花丛在 5c/5d 花坛内补种，不占 CINING_PROPS 格）。锚格底边中心 (c+0.5, r+1)，
    # 画克制接触影后按 PROP_DISPLAY_SIZE 显式显示尺寸登记立物（stone-bench/flowerpot 复用坤宁宫 webp）。
    for p in props:
        kind = p["kind"]
        if kind not in GENERIC_PROP_KINDS:
            continue
        c, r = p["at"]
        cx, cy = (c + 0.5) * S, (r + 1) * S
        rx, ry, sh_a = GENERIC_PROP_SHADOW[kind]
        A.draw_contact_shadow(img, cx, cy - 2.0, rx, ry, alpha=sh_a)
        add_standee(kind, cx, cy, size=PROP_DISPLAY_SIZE[kind])

    # 5g) 海棠树（只有西院盛花 / 东院枯枝两株；北庭无树，不画水面倒影）
    for t in trees:
        c, r = t["at"]
        cx, cy = c * S + S / 2, r * S + S * 0.72
        state = t["state"]
        # 树冠大柔影投在树根右下（暮春午后左上光）+ 根脚接触影
        A.draw_contact_shadow(img, cx + 18, cy + 10, 118, 38, alpha=68)
        A.draw_contact_shadow(img, cx, cy + 2, 50, 20, alpha=96)
        if (c, r) not in bed_member:
            d = ImageDraw.Draw(img)
            d.ellipse((cx - 34, cy - 14, cx + 34, cy + 12), fill=rgba(P["white_stone"]))
            d.ellipse((cx - 34, cy - 14, cx + 34, cy + 12), outline=rgba(P["plinth"]), width=3)
            # 树池小椭圆土面也铺同一张无缝土纹（2026-12-20 邮件 261）
            SO.paint_soil_ellipse(img, (cx - 24, cy - 9, cx + 24, cy + 8), seed=261_900 + c * 31 + r * 97)
        flip_tree = state == "bare"
        add_standee("tree-bloom" if state == "bloom" else "tree-bare", cx, cy, flip=flip_tree)
        # 红绸锚点（源 px）：挂在新海棠右侧/枯枝外侧低枝上（花瓣不遮住结）
        if state == "bloom":
            sx, sy = cx + 76, cy - 156
        else:
            sx, sy = cx - 78, cy - 146
        silk_anchors.append({"id": t["id"], "x": round(sx * 2), "y": round(sy * 2), "kind": state})

    # 5h) 半截檐立物已删除（2026-12-19 视觉复审追加）：
    # 大屋顶贴图无论落在路中还是宫墙下沿，都像从别处剪来摆在院子里的模型，
    # 墙面/人物比例与落脚关系对不上。格外的宫墙金檐仍由底图 draw_walls 绘制。

    # 5i) 可走草格只保留底图里的低草与野花：
    # 旧版在每一格 `~` 上再竖 2.5 格高的玉簪/牡丹/芦苇，玩家能从花叶里直接穿过去；
    # 这里删除这批高立物。真正的花坛（o/#）仍由上方的牡丹立物覆盖。

    # 5j) 芦苇只长在水里：根格必须是水面（不是桥面、门槛、石堤或池岸）。
    # 位置沿三处水池的南北岸内侧错开，避开桥格与荷叶聚落。
    for gx, gy in [
        (17.2, 40.8), (20.8, 46.1), (16.9, 45.7),
        (30.8, 40.8), (28.2, 46.2), (31.9, 45.7),
        (21.7, 23.1), (26.2, 24.3),
    ]:
        px, py = gx * S, gy * S
        cell = (int(px // S), int(py // S))
        if cell not in water or cell in bridge_cells or cell in gate_door_cells:
            continue
        add_standee("reeds", px, py)

    # 5k) 兜底：高花立物的根格若落在可走通的普通地面（脚下没有 'o' 花坛/石座/树座），
    # 不发布为会遮人的立物；否则玩家可以穿进花丛。贴地草叶和落瓣仍保留在底图。
    blocked_cells = {(c, r) for r in range(ROWS) for c in range(COLS) if rows[r][c] in '#o'} | water
    standees = [
        s for s in standees
        if s["name"] not in ("hosta", "peony-main", "peony-white", "peony-pink", "flower-cluster-pink", "flower-cluster-iris")
        or (s["col"], s["row"]) in blocked_cells
    ]

    # 落瓣堆（贴地烘进底图，雾下）：西树根系南侧、东石院、南花圃
    for (px_, py_, pw_) in [(9.0 * S, 57.0 * S, 98), (43.2 * S, 59.2 * S, 86), (15.0 * S, 61.4 * S, 82), (30.6 * S, 61.2 * S, 82)]:
        bake_sprite("petals", px_, py_, width=pw_, alpha=220)

    if "--debug-art" in sys.argv:
        img.convert("RGB").crop((14*S,37*S,24*S,49*S)).save(PREVIEW / "dbg-after-decor.png")
    # ---- 6) （2026-12-20 已删）南池树倒影：用户反馈「池子里有树的倒影却没有树，很突兀。把倒影删了换点别的东西。」
    # 倒影贴片不再生成；断桥池改由运行时 CiningGarden 的锦鲤（CINING_KOI_PLAN）承担池中生气。
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    PREVIEW.mkdir(parents=True, exist_ok=True)

    # ---- 7) 红绸 4 帧（36×34 独立贴片；运行时整帧换 texture，减弱动效停第 0 帧）
    FRAME_W, FRAME_H = 36, 34
    for f in range(4):
        patch = A.silk_patch(1.0, frame=f)
        frame = Image.new("RGBA", (FRAME_W, FRAME_H), (0, 0, 0, 0))
        frame.alpha_composite(patch, ((FRAME_W - patch.width) // 2, 2))
        save_webp_atomic(frame, OUT_DIR / f"silk-{f}.webp", quality=92, method=6)

    # ---- 8) 整体淡淡日光/冷影（不盖字、不加黑角——白雾/战斗层各自处理）
    img = A.draw_light_wash(img, alpha=16)
    deco_img = A.draw_light_wash(deco_img, alpha=16, preserve_alpha=True)

    # ---- 9) 切块导出 8 块（24×18 格 @48px = 1152×864）
    blocks = []
    deco_blocks = []
    full_rgb = img.convert("RGB")
    for br in range(BLOCK_ROWS):
        for bc in range(BLOCK_COLS):
            idx = br * BLOCK_COLS + bc
            box = (bc * BLOCK_W * S, br * BLOCK_H * S, (bc + 1) * BLOCK_W * S, (br + 1) * BLOCK_H * S)
            block = full_rgb.crop(box)
            save_webp_atomic(block, OUT_DIR / f"terrain-{idx}.webp", quality=92, method=6)
            blocks.append({
                "index": idx, "key": f"img.map.ch01.cining.terrain{idx}",
                "url": f"assets/img/map/ch01/cining/terrain-{idx}.webp",
                "col": bc * BLOCK_W, "row": br * BLOCK_H, "cols": BLOCK_W, "rows": BLOCK_H,
                "w": BLOCK_W * S, "h": BLOCK_H * S,
            })
            # 水面装饰独立层：只导出非空分块（RGBA；与 terrain 同尺寸/同网格/同 2× NEAREST 显示）。
            deco_block = deco_img.crop(box)
            if deco_block.getchannel("A").getbbox() is not None:
                save_webp_atomic(deco_block, OUT_DIR / f"water-deco-{idx}.webp", quality=92, method=6)
                deco_blocks.append({
                    "index": idx, "key": f"img.map.ch01.cining.waterDeco{idx}",
                    "url": f"assets/img/map/ch01/cining/water-deco-{idx}.webp",
                    "col": bc * BLOCK_W, "row": br * BLOCK_H, "cols": BLOCK_W, "rows": BLOCK_H,
                    "w": BLOCK_W * S, "h": BLOCK_H * S,
                })

    # ---- 11) 预览
    full_rgb.resize((COLS * S // 3, ROWS * S // 3), Image.LANCZOS).save(PREVIEW / "cining-full.png")
    # 局部放大：池心 / 西院 / 南夹道 / 狮庭 / 北庭
    def zoom(name: str, c: int, r: int, cols: int = 12, rows: int = 16, scale: int = 2):
        x0, y0 = max(0, c) * S, max(0, r) * S
        crop = full_rgb.crop((x0, y0, x0 + cols * S, y0 + rows * S))
        crop.resize((crop.width * scale, crop.height * scale), Image.NEAREST).save(PREVIEW / f"cining-zoom-{name}.png")
    zoom("pond", 12, 34, 24, 16, 1)
    zoom("west", 3, 50, 13, 9, 2)
    zoom("south", 18, 58, 13, 12, 2)
    zoom("lion", 14, 13, 20, 16, 1)

    # ---- 11b) 存档缩略图（常驻 core 包 96×96；取全图最大水面为中心的正方形）
    try:
        comps_all = sorted(biggest_components(water), key=len, reverse=True)
        if comps_all:
            pond = comps_all[0]
            pc = (min(c for c, _ in pond) + max(c for c, _ in pond) + 1) / 2
            pr = (min(r for _, r in pond) + max(r for _, r in pond) + 1) / 2
            side = 26.0
            # 不超界
            cx0 = min(max(pc - side / 2, 0), COLS - side)
            cy0 = min(max(pr - side / 2, 0), ROWS - side)
            box = (int(cx0 * S), int(cy0 * S), int((cx0 + side) * S), int((cy0 + side) * S))
            thumb = full_rgb.crop(box).resize((96, 96), Image.LANCZOS)
            save_webp_atomic(thumb, ROOT / "public" / "assets" / "img" / "core" / "save_cining.webp", quality=94, method=6)
            print(f"[cining] save thumb -> public/assets/img/core/save_cining.webp (crop {[round(v) for v in box]})")
    except Exception as exc:  # 缩略图失败不阻断底图
        print(f"[cining] thumb skipped: {exc}")

    # ---- 12) 生成运行时元数据
    water_rects = []
    for comp in biggest_components(water, min_size=3):
        min_c = min(c for c, _ in comp)
        max_c = max(c for c, _ in comp)
        min_r = min(r for _, r in comp)
        max_r = max(r for _, r in comp)
        water_rects.append([min_c, min_r, max_c + 1, max_r + 1])
    water_rects.sort()

    petals = []
    for t in trees:
        if t["state"] == "bloom":
            petals.append({"x": (t["at"][0] + 0.5) * S * 2, "y": (t["at"][1] + 0.2) * S * 2, "rx": 150, "ry": 60, "kind": "bloom"})
    # 花径带上的落瓣：取花径格的 bbox 分块
    f_cells = [(c, r) for r in range(ROWS) for c in range(COLS) if terrain[r][c] == 'f']
    petals_groups = []
    for comp in biggest_components(set(f_cells), min_size=2):
        min_c = min(c for c, _ in comp); max_c = max(c for c, _ in comp)
        min_r = min(r for _, r in comp); max_r = max(r for _, r in comp)
        petals_groups.append({"x": (min_c + max_c + 1) / 2 * S * 2, "y": (min_r + max_r + 1) / 2 * S * 2,
                              "rx": (max_c - min_c + 1) / 2 * S * 2 * 0.85, "ry": (max_r - min_r + 1) / 2 * S * 2 * 0.85, "kind": "path"})
    for g in petals_groups:
        petals.append(g)

    trees_meta = []
    for t in trees:
        c, r = t["at"]
        trees_meta.append({
            "id": t["id"], "state": t["state"], "col": c, "row": r,
            "x": round((c + 0.5) * S * 2), "y": round((r + 0.72) * S * 2),
        })

    lines = []
    lines.append("/**")
    lines.append(" * 慈宁宫宫苑运行时元数据 —— 由 `tools/compose-cining-map.py` 生成，**不要手改**。")
    lines.append(" *")
    lines.append(" * 源数据来自 `src/map/rooms/ch01-cining.ts`（C1）：ASCII 碰撞 + CINING_TERRAIN 地表 +")
    lines.append(" * CINING_TREES / CINING_GATES / CINING_POINTS / CINING_ZONES。重新合成会重写本文件。")
    lines.append(" * 坐标：`col/row` 零基格；`x/y/w/h` 为世界设计像素（96/格，与 RoomDef.tileSize 一致）。")
    lines.append(" */")
    lines.append("")
    lines.append("export interface CiningMapBlock {")
    lines.append("  readonly index: number;")
    lines.append("  readonly key: string;")
    lines.append("  readonly url: string;")
    lines.append("  readonly col: number;")
    lines.append("  readonly row: number;")
    lines.append("  readonly cols: number;")
    lines.append("  readonly rows: number;")
    lines.append("  readonly w: number;")
    lines.append("  readonly h: number;")
    lines.append("}")
    lines.append("")
    lines.append("/** 立物不透明覆盖格（col/row 零基格，weight=该格被不透明像素覆盖的比例），供白雾/遮挡收敛。 */")
    lines.append("export interface CiningMapStandeeProbe {")
    lines.append("  readonly col: number;")
    lines.append("  readonly row: number;")
    lines.append("  readonly weight: number;")
    lines.append("}")
    lines.append("")
    lines.append("/** 宫苑立物（树/牡丹/叠石/石灯/绿篱/芦苇等）：根底锚点世界 px。 */")
    lines.append("export interface CiningMapStandee {")
    lines.append("  readonly name: string;")
    lines.append("  readonly key: string;")
    lines.append("  readonly x: number;")
    lines.append("  readonly y: number;")
    lines.append("  readonly w: number;")
    lines.append("  readonly h: number;")
    lines.append("  readonly col: number;")
    lines.append("  readonly row: number;")
    lines.append("  readonly flip: boolean;")
    lines.append("  readonly probes: readonly CiningMapStandeeProbe[];")
    lines.append("}")
    lines.append("")
    lines.append("export const CINING_MAP_BLOCKS: readonly CiningMapBlock[] = [")
    for b in blocks:
        lines.append("  { " + ", ".join(f"{k}: {json.dumps(v)}" for k, v in b.items()) + " },")
    lines.append("];")
    lines.append("")
    lines.append("/**")
    lines.append(" * 高处屋檐/墙体（邮件 uid=277 第 5 条）：`draw_walls` 画到的墙格按行连续段（跨块已切开）。")
    lines.append(" * `sx/sy/sw/sh` 是所属底图纹理的源像素矩形；`x/y/w/h` 是世界设计像素矩形；")
    lines.append(" * `bottomY` 是该墙行底缘（世界设计 y），运行时用 `ciningOverheadDepth(bottomY)` 与立物/角色同表排序。")
    lines.append(" */")
    lines.append("export interface CiningMapOverhead {")
    lines.append("  readonly index: number;")
    lines.append("  readonly key: string;")
    lines.append("  readonly sx: number;")
    lines.append("  readonly sy: number;")
    lines.append("  readonly sw: number;")
    lines.append("  readonly sh: number;")
    lines.append("  readonly x: number;")
    lines.append("  readonly y: number;")
    lines.append("  readonly w: number;")
    lines.append("  readonly h: number;")
    lines.append("  readonly col: number;")
    lines.append("  readonly row: number;")
    lines.append("  readonly cols: number;")
    lines.append("  readonly bottomY: number;")
    lines.append("}")
    lines.append("")
    lines.append("export const CINING_MAP_OVERHEAD: readonly CiningMapOverhead[] = [")
    for o in overhead_runs:
        lines.append("  { " + ", ".join(f"{k}: {json.dumps(v)}" for k, v in o.items()) + " },")
    lines.append("];")
    lines.append("")
    lines.append("export const CINING_MAP_TILE = 96;")
    lines.append("export const CINING_MAP_COLS = 48;")
    lines.append("export const CINING_MAP_ROWS = 72;")
    lines.append("")
    lines.append("/** 水面装饰独立层（荷叶/莲苞等，2026-12-20 邮件 268 从底图拆出）：与地形同块同坐标，")
    lines.append(" *  仅非空分块；运行时叠在锦鲤与半透明水面之上、C4 桥面/角色/白雾之下。 */")
    lines.append("export const CINING_MAP_WATER_DECORS: readonly CiningMapBlock[] = [")
    for b in deco_blocks:
        lines.append("  { " + ", ".join(f"{k}: {json.dumps(v)}" for k, v in b.items()) + " },")
    lines.append("];")
    lines.append("")
    lines.append("/** 荷叶/莲苞簇世界矩形（底根中心锚点 x/y + w/h；与独立装饰层同一批烘焙坐标，供遮挡验收对拍）。 */")
    lines.append("export const CINING_MAP_WATER_LOTUS: readonly { readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly col: number; readonly row: number }[] = [")
    for l in lotus_clusters:
        lines.append("  { " + ", ".join(f"{k}: {json.dumps(v)}" for k, v in l.items()) + " },")
    lines.append("];")
    lines.append("")
    lines.append("/** 水面连通块的外接格矩形 [c0,r0,c1,r1)（运行时画水纹用）。 */")
    lines.append("export const CINING_MAP_WATER_RECTS: readonly (readonly [number, number, number, number])[] = [")
    for w in water_rects:
        lines.append(f"  [{w[0]}, {w[1]}, {w[2]}, {w[3]}],")
    lines.append("];")
    lines.append("")
    lines.append("/** 红绸 4 帧独立贴片：每帧 36×34，4 帧循环（减弱动效停第 0 帧）。 */")
    lines.append("export const CINING_MAP_SILK = { keys: ['img.map.ch01.cining.silk0', 'img.map.ch01.cining.silk1', 'img.map.ch01.cining.silk2', 'img.map.ch01.cining.silk3'] as const, frameW: 36, frameH: 34, frames: 4, frameMs: 420 } as const;")
    lines.append("")
    lines.append("/** 分区（世界像素矩形；未探索剪影按它画双线轮廓）。 */")
    lines.append("export const CINING_MAP_ZONES: readonly { readonly id: string; readonly title: string; readonly rect: readonly [number, number, number, number] }[] = [")
    for z in zones:
        c0, r0, c1, r1 = z["rect"]
        lines.append(f"  {{ id: {json.dumps(z['id'])}, title: {json.dumps(z['title'])}, rect: [{c0 * S * 2}, {r0 * S * 2}, {(c1 + 1) * S * 2}, {(r1 + 1) * S * 2}] }},")
    lines.append("];")
    lines.append("")
    lines.append("/** 红绸锚点（世界像素；只挂西院花树与东院枯枝两处）。 */")
    lines.append("export const CINING_MAP_SILK_ANCHORS: readonly { readonly id: string; readonly x: number; readonly y: number; readonly kind: string }[] = [")
    for a in silk_anchors:
        lines.append("  { " + ", ".join(f"{k}: {json.dumps(v)}" for k, v in a.items()) + " },")
    lines.append("];")
    lines.append("")
    lines.append("/** 海棠树世界坐标（x/y = 树根脚底）；只有西院盛花、东院枯枝，北庭无树。 */")
    lines.append("export const CINING_MAP_TREES: readonly { readonly id: string; readonly state: string; readonly col: number; readonly row: number; readonly x: number; readonly y: number }[] = [")
    for t in trees_meta:
        lines.append("  { " + ", ".join(f"{k}: {json.dumps(v)}" for k, v in t.items()) + " },")
    lines.append("];")
    lines.append("")
    lines.append("/** 落瓣源（bloom=花树冠下，path=花径带）。 */")
    lines.append("export const CINING_MAP_PETAL_SOURCES: readonly { readonly x: number; readonly y: number; readonly rx: number; readonly ry: number; readonly kind: string }[] = [")
    for p in petals:
        lines.append("  { " + ", ".join(f"{k}: {json.dumps(round(v) if isinstance(v, float) else v)}" for k, v in p.items()) + " },")
    lines.append("];")
    lines.append("")
    lines.append("/** 立物清单（按根底 y 由 garden 用 characterDepth 与角色同表排序；默认贴图源像素 ×2 整数显示；")
    lines.append(" *  石灯例外：STANDEE_DISPLAY_FACTOR 0.5 倍率 = 1× 源图 82×140 显示，探针按同一半尺寸预计算；")
    lines.append(" *  补景立物（石凳/花盆/石桌/铜缸/低矮花丛/石笋）走 PROP_DISPLAY_SIZE 显式显示尺寸，探针按 (w/2,h/2) 源 px 预计算）。 */")
    lines.append("export const CINING_MAP_STANDEES: readonly CiningMapStandee[] = [")
    for s in standees:
        probes_s = ", ".join(f"{{ col: {p['col']}, row: {p['row']}, weight: {p['weight']} }}" for p in s["probes"])
        lines.append(
            f"  {{ name: {json.dumps(s['name'])}, key: {json.dumps(s['key'])}, x: {s['x']}, y: {s['y']}, w: {s['w']}, h: {s['h']}, "
            f"col: {s['col']}, row: {s['row']}, flip: {'true' if s['flip'] else 'false'}, probes: [{probes_s}] }},"
        )
    lines.append("];")
    lines.append("")
    lines.append("/** 每格地表码（与 CINING_TERRAIN 同源，写进生成物方便测试对拍）。 */")
    lines.append("export const CINING_MAP_TERRAIN: readonly string[] = [")
    for line in terrain:
        lines.append(f"  '{line}',")
    lines.append("];")
    lines.append("")
    GEN_TS.write_text("\n".join(lines))

    manifest = {
        "tile": S, "cols": COLS, "rows": ROWS, "blocks": blocks,
        "waterDecors": deco_blocks,
        "waterLotus": lotus_clusters,
        "draft": draft, "trees": trees, "zones": [z["id"] for z in zones],
        "waterRects": water_rects, "silkAnchors": silk_anchors,
        "terrainSource": "draft" if draft else "C1",
        "overheadRuns": len(overhead_runs),
        "flowerBeds": flower_beds_meta,
        "standees": [{k: v for k, v in s.items() if not k.startswith("_")} for s in standees],
    }
    (PREVIEW / "cining-map-manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2))
    total = sum((OUT_DIR / f"terrain-{i}.webp").stat().st_size for i in range(8))
    print(f"[cining] {'DRAFT' if draft else 'C1'} terrain -> 8 blocks {BLOCK_W * S}x{BLOCK_H * S}, total {total / 1024:.0f} KB (webp)")
    deco_total = sum((OUT_DIR / f"water-deco-{b['index']}.webp").stat().st_size for b in deco_blocks)
    print(f"[cining] water decors -> {len(deco_blocks)} blocks ({[b['index'] for b in deco_blocks]}), total {deco_total / 1024:.1f} KB (webp)")
    print(f"[cining] standees {len(standees)}: " + ", ".join(f"{s['name']}@{s['col']},{s['row']}" for s in standees))
    print(f"[cining] flower beds -> {flower_state['n']} peony in {len(flower_beds_meta)} beds: "
          + ", ".join(f"[{b['minx']}-{b['maxx']},{b['miny']}-{b['maxy']}]x{b['peony']}" for b in flower_beds_meta))
    print(f"[cining] clusters -> {sum(1 for b in flower_beds_meta if b['cluster'])} low clusters, "
          f"{sum(1 for s in standees if s['name'] == 'hosta')} hosta")
    print(f"[cining] overhead wall runs -> {len(overhead_runs)} (y-sort rows)")
    print(f"[cining] meta -> {GEN_TS.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
