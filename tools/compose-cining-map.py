#!/usr/bin/env python3
"""慈宁宫宫苑底图合成（纯 Pillow、确定性、无 AI 生成）。

读 C1 的 `src/map/rooms/ch01-cining.ts`：
  - `CINING_ROOM.ascii`（48×72 碰撞字符，用作「哪格能站 / 哪格是墙/水」）
  - `CINING_TERRAIN`（48×72 地表码，**只看这个决定地面材质**）
  - `CINING_TREES`（海棠三态 + 红绸落点）
  - `CINING_GATES`（门/桥/倒影动态格 → 静态底图只留门槛与断桥桩）
  - `CINING_POINTS`（四狮基座等）
  - `CINING_ZONES`（分区，用来判「院内」的假山/花障）
  - `CINING_WATERWORKS`（四狮水槽，C4 画）

没有 `CINING_TERRAIN` 时（仅本地预览，用 `--draft` 读 `.evidence/cining/C1/ascii.txt`）
按草稿 ASCII 做一个**临时**地表推断，只为提前看画面，不写进生成元数据。

输出
----
  public/assets/img/map/ch01/cining/terrain-0..7.webp   2×4 块，每块 1152×864（24×18 格 @48px）
  public/assets/img/map/ch01/cining/reflection.webp      池面海棠倒影（半繁花半枯枝，RGBA）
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
    "stele": "img.map.ch01.cining.standee.stele",
    "eave": "img.map.ch01.cining.standee.eave",
    "reeds": "img.map.ch01.cining.standee.reeds",
    "hosta": "img.map.ch01.cining.standee.hosta",
    "hedge-h": "img.map.ch01.cining.standee.hedgeH",
    "rail": "img.map.ch01.cining.standee.rail",
    "post": "img.map.ch01.cining.standee.post",
    "peony-pink": "img.map.ch01.cining.standee.peonyPink",
    "peony-white": "img.map.ch01.cining.standee.peonyWhite",
}
_SPRITE_CACHE: dict[str, Image.Image] = {}


def sprite(name: str) -> Image.Image:
    if name not in _SPRITE_CACHE:
        _SPRITE_CACHE[name] = Image.open(SLICES / f"{name}.png").convert("RGBA")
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
        {"id": "westCorridor", "title": "西碑廊", "rect": [4, 17, 14, 35]},
        {"id": "eastCorridor", "title": "东碑廊", "rect": [34, 17, 43, 35]},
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
            {"id": "tree.north", "at": [24, 23], "state": "reflection"},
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


def make_reflection(pond: set[tuple[int, int]], parts: list[dict], *, seed: int) -> tuple[Image.Image, dict]:
    """把若干倒立海棠（先正画再上下翻转、压扁、逐行错位）烘进指定水面，返回 (RGBA 贴片, 世界矩形)。

    `parts`：`{state, fx, fy, scale, widen, squash, seed}`，`fx/fy` 是相对池中心的比例。
    """
    if not pond:
        return Image.new("RGBA", (8, 8), (0, 0, 0, 0)), {"x": 0, "y": 0, "w": 0, "h": 0}
    min_c = min(c for c, _ in pond); max_c = max(c for c, _ in pond)
    min_r = min(r for _, r in pond); max_r = max(r for _, r in pond)
    pad = 1
    c0, r0, c1, r1 = min_c - pad, min_r - pad, max_c + 1 + pad, max_r + 1 + pad
    w, h = (c1 - c0) * S, (r1 - r0) * S
    ox, oy = -c0 * S, -r0 * S
    mask = Image.new("L", (w, h), 0)
    md = ImageDraw.Draw(mask)
    for (c, r) in pond:
        md.rectangle((c * S + ox, r * S + oy, (c + 1) * S + ox - 1, (r + 1) * S + oy - 1), fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(1.1))

    refl = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    pcx = (min_c + max_c + 1) / 2 * S
    pcy = (min_r + max_r + 1) / 2 * S
    pond_w = (max_c - min_c + 1) * S
    pond_h = (max_r - min_r + 1) * S
    for part in parts:
        src_tree = sprite("tree-bloom" if part["state"] == "bloom" else "tree-bare")
        sc = float(part["scale"])
        tree = src_tree.resize((max(1, round(src_tree.width * sc)), max(1, round(src_tree.height * sc))), Image.LANCZOS)
        tmp = Image.new("RGBA", (560, 480), (0, 0, 0, 0))
        tmp.alpha_composite(tree, (int(round(280 - tree.width / 2)), int(round(450 - tree.height))))
        bbox = tmp.getbbox()
        if not bbox:
            continue
        crop = tmp.crop(bbox).transpose(Image.Transpose.FLIP_TOP_BOTTOM)
        rw = max(1, int(crop.width * part.get("widen", 1.08)))
        rh = max(1, int(crop.height * part.get("squash", 0.72)))
        crop = crop.resize((rw, rh), Image.LANCZOS).filter(ImageFilter.GaussianBlur(0.7))
        # 逐行小幅水平错位（被水波轻轻打断）
        rng = rng_for(seed, part["seed"], 7)
        wob = Image.new("RGBA", crop.size, (0, 0, 0, 0))
        for y in range(crop.height):
            shift = int(round(math.sin(y / (6.0 if crop.height > 110 else 4.0)) * 2.0 + rng.uniform(-0.4, 0.4)))
            row = crop.crop((0, y, crop.width, y + 1))
            wob.paste(row, (shift, y))
        alpha = wob.getchannel("A").point(lambda v: int(v * part.get("alpha", 0.8)))
        tinted = Image.new("RGBA", wob.size, (22, 68, 78, 255))
        tinted.putalpha(alpha)
        mix = Image.blend(tinted, wob, part.get("tint", 0.6))
        mix.putalpha(alpha)
        target_x = pcx + part.get("fx", 0) * pond_w
        target_y = pcy + part.get("fy", 0) * pond_h
        px = int(round(target_x - rw / 2 + ox))
        py = int(round(target_y - rh / 2 + oy))
        refl.alpha_composite(mix, (max(0, px), max(0, py)))

    # 水平细带错位，像倒影被池面的波纹切成一条条
    sliced = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    rng = rng_for(seed, 31)
    y = 0
    while y < h:
        band_h = rng.randrange(3, 6)
        shift = rng.choice([-2, -1, 0, 0, 1, 2]) if h > 240 else rng.choice([-1, 0, 0, 1])
        row = refl.crop((0, y, w, min(h, y + band_h)))
        sliced.alpha_composite(row, (shift, y))
        y += band_h
    sliced.putalpha(Image.composite(sliced.getchannel("A"), Image.new("L", (w, h), 0), mask))
    meta = {"x": c0 * S * 2, "y": r0 * S * 2, "w": w * 2, "h": h * 2}
    return sliced, meta


def draw_reflection(water: set[tuple[int, int]], trees: list[dict], seed: int) -> tuple[Image.Image, dict, set[tuple[int, int]], dict]:
    """断桥池（南池）倒影 + 北侧四狮庭水池的两态倒影（半枯半盛 / 狮谜全通后的整树）。

    返回 (南池贴片, 南池矩形, 北池格, 北池结果字典)。
    """
    comps = sorted(biggest_components(water), key=len, reverse=True)
    main = comps[0]
    m_min_r = min(r for _, r in main); m_max_r = max(r for _, r in main)
    pond = set(main)
    for comp in comps[1:]:
        c_min_r = min(r for _, r in comp); c_max_r = max(r for _, r in comp)
        if c_max_r >= m_min_r and c_min_r <= m_max_r:
            pond |= comp
    south_parts = [
        {"state": "bloom", "fx": -0.22, "fy": -0.02, "scale": 1.1, "widen": 1.08, "squash": 0.74, "seed": 11},
        {"state": "bare", "fx": 0.22, "fy": -0.02, "scale": 1.1, "widen": 1.08, "squash": 0.74, "seed": 23},
    ]
    south, south_meta = make_reflection(pond, south_parts, seed=seed)

    # 北池：含 tree.north 格（[24,23]）的那一片水面
    north_tree = next((t for t in trees if t["state"] == "reflection"), None)
    north_cell = tuple(north_tree["at"]) if north_tree else None
    north_pond: set[tuple[int, int]] = set()
    if north_cell:
        for comp in comps:
            if north_cell in comp:
                north_pond = set(comp)
                break
    if not north_pond:
        north_pond = comps[-1] if len(comps) > 1 else pond
    half_parts = [
        {"state": "bloom", "fx": -0.21, "fy": 0.06, "scale": 0.68, "widen": 1.04, "squash": 0.62, "seed": 31, "alpha": 0.86, "tint": 0.62},
        {"state": "bare", "fx": 0.21, "fy": 0.06, "scale": 0.68, "widen": 1.04, "squash": 0.62, "seed": 43, "alpha": 0.86, "tint": 0.62},
    ]
    whole_parts = [
        {"state": "bloom", "fx": -0.17, "fy": 0.04, "scale": 0.82, "widen": 1.12, "squash": 0.68, "seed": 31, "alpha": 0.88, "tint": 0.64},
        {"state": "bloom", "fx": 0.0, "fy": 0.02, "scale": 0.94, "widen": 1.16, "squash": 0.7, "seed": 55, "alpha": 0.92, "tint": 0.66},
        {"state": "bloom", "fx": 0.17, "fy": 0.04, "scale": 0.82, "widen": 1.12, "squash": 0.68, "seed": 43, "alpha": 0.88, "tint": 0.64},
    ]
    north_half, north_meta = make_reflection(north_pond, half_parts, seed=seed + 100)
    north_whole, whole_meta = make_reflection(north_pond, whole_parts, seed=seed + 200)
    north = {"pond": north_pond, "half": north_half, "whole": north_whole, "meta": north_meta, "wholeMeta": whole_meta}
    return south, south_meta, north_pond, north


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
    stele_cells = {cell for cell, kind in prop_kind.items() if kind == "stele"}
    lantern_cells = {cell for cell, kind in prop_kind.items() if kind == "lantern"}
    assert len(rows) == ROWS and all(len(r) == COLS for r in rows), "ascii must be 48x72"
    assert len(terrain) == ROWS and all(len(r) == COLS for r in terrain), "terrain must be 48x72"

    img = Image.new("RGBA", (COLS * S, ROWS * S), rgba(P["stone"]))

    def cell_xy(c: int, r: int) -> tuple[int, int]:
        return c * S, r * S

    standees: list[dict] = []
    standee_dedupe: set[tuple[str, int, int]] = set()

    def add_standee(name: str, x_src: float, y_src: float, *, flip: bool = False) -> dict:
        """登记一个立物（源图坐标：根底锚点）；自动计算不透明覆盖格权重供白雾/遮挡用。"""
        sp = sprite(name)
        key = (name, int(round(x_src)), int(round(y_src)))
        if key in standee_dedupe:
            return next(s for s in standees if (s["_name"], s["_xs"], s["_ys"]) == (name, int(round(x_src)), int(round(y_src))))
        standee_dedupe.add(key)
        alpha_src = sp.getchannel("A")
        if flip:
            alpha_src = alpha_src.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        aw, ah = alpha_src.size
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
            "w": aw * 2, "h": ah * 2,
            "col": anchor_col, "row": anchor_row,
            "flip": bool(flip),
            "probes": [{"col": p["col"], "row": p["row"], "weight": p["weight"]} for p in probes],
        }
        standees.append(rec)
        return rec

    def bake_sprite(name: str, x_src: float, y_src: float, *, width: int | None = None,
                    flip: bool = False, tint: tuple[int, int, int] | None = None, alpha: int = 255) -> None:
        """把透明小贴片烘进底图（根底锚点）；用于荷叶/落瓣堆等贴地装饰。"""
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
        img.alpha_composite(sp, (int(round(x_src - sp.width / 2)), int(round(y_src - sp.height))))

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
                # 碑廊地面：每四行隔一段刻一枚团花纹，竖向错开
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
    # 荷叶/莲苞（水面贴饰，烘进底图；避开桥格行）与地面落瓣堆
    for (lx, ly, lw) in [
        (18.0 * S, 41.7 * S, 126), (21.2 * S, 46.2 * S, 112),
        (28.0 * S, 41.7 * S, 126), (31.1 * S, 46.2 * S, 112),
        (23.4 * S, 24.5 * S, 104), (26.5 * S, 22.9 * S, 96),
    ]:
        if 0 <= lx < COLS * S and 0 <= ly < ROWS * S and water:
            cell = (int(lx // S), int((ly - 4) // S))
            if cell in water:
                bake_sprite("lotus", lx, ly, width=lw)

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
    A.draw_walls(img, walls, S, doors=skip_walls, deep=deep_walls)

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
    # 收集被 ASCII 'o' 挡住但又不是水的格子（矮座/花坛/树座/石座/残碑/柱础）
    low_obstacles: set[tuple[int, int]] = set()
    for r in range(ROWS):
        for c in range(COLS):
            if rows[r][c] == 'o' and (c, r) not in water and (c, r) not in walls:
                low_obstacles.add((c, r))
    for key in ("reflection",):
        for cell in gates.get(key, []):
            low_obstacles.discard(cell)

    lion_cells = {tuple(p) for p in points.get("lions", [])}
    tree_cells = {tuple(t["at"]): t for t in trees}

    def center(c: int, r: int) -> tuple[float, float]:
        return c * S + S / 2, r * S + S / 2

    # 先铺「大的」：树 / 假山 / 半截檐 / 影壁 / 碑 —— 再铺小的花 / 草 / 灯
    silk_anchors: list[dict] = []

    if "--debug-art" in sys.argv:
        img.convert("RGB").crop((14*S,37*S,24*S,49*S)).save(PREVIEW / "dbg-after-threshold.png")
    # 5a) 四狮基座：圆形石台 + 回纹圈（狮身由 C4 画）
    for (c, r) in sorted(lion_cells):
        cx, cy = center(c, r)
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
        bx0, by0 = min(xs) * S, min(ys) * S
        bx1, by1 = (max(xs) + 1) * S, (max(ys) + 1) * S
        cx, cy = (bx0 + bx1) / 2, (by0 + by1) / 2
        A.draw_contact_shadow(img, cx, by1 - 10, (bx1 - bx0) / 2 - 4, 18, alpha=96)
        d = ImageDraw.Draw(img)
        d.rounded_rectangle((bx0 - 2, by0 - 2, bx1 + 2, by1 + 2), radius=10, fill=rgba(P["white_stone"]))
        d.rounded_rectangle((bx0 - 2, by0 - 2, bx1 + 2, by1 + 2), radius=10, outline=rgba(P["plinth"]), width=4)
        d.line((bx0 + 6, by0 + 1, bx1 - 6, by0 + 1), fill=rgba(P["white_stone_light"], 190), width=2)
        d.rounded_rectangle((bx0 + 8, by0 + 9, bx1 - 8, by1 - 8), radius=7, fill=rgba(P["soil"]))
        # 牡丹改独立立物（石沿/土面留底图，花丛随 y 排序）；树池由树本体占据，不排牡丹
        bw, bh = bx1 - bx0, by1 - by0
        has_tree = any(min(xs) <= tc <= max(xs) and min(ys) <= tr <= max(ys) for (tc, tr) in tree_cells)
        # 土面内侧加柔和植被暗影，供立物压住
        d.ellipse((bx0 + 12, cy - 2, bx1 - 12, cy + bh * 0.28), fill=rgba((36, 52, 40), 78))
        if not has_tree:
            variants = ["peony-pink", "peony-main", "peony-white"]
            if bw >= bh:
                n = max(1, int(bw / 62))
                for i in range(n):
                    fx = bx0 + (i + 0.5) * bw / n + rng.uniform(-5, 5)
                    fy = by1 - 5 + rng.uniform(-2, 3)
                    add_standee(variants[(i + minx) % len(variants)], fx, fy)
            else:
                n = max(1, int(bh / 62))
                for i in range(n):
                    fy = by0 + (i + 0.55) * bh / n + rng.uniform(-2, 2)
                    add_standee(variants[(i + miny) % len(variants)], cx + rng.uniform(-4, 4), fy)

    # 5d) 其余被挡住的 planter（南岸 / 前庭 / 西院花台）：石沿花坛，按连通块成组
    for comp in biggest_components(planter_rest, min_size=1):
        cells_sorted = sorted(comp)
        xs = [c for c, _ in comp]; ys = [r for _, r in comp]
        minx, maxx, miny, maxy = min(xs), max(xs), min(ys), max(ys)
        bx0, by0 = minx * S, miny * S
        bw, bh = (maxx - minx + 1) * S, (maxy - miny + 1) * S
        cx, cy = bx0 + bw / 2, by0 + bh / 2
        A.draw_contact_shadow(img, cx, by0 + bh - 6, bw / 2 + 2, 12, alpha=90)
        d = ImageDraw.Draw(img)
        d.rounded_rectangle((bx0 + 1, by0 + 1, bx0 + bw - 2, by0 + bh - 2), radius=9, fill=rgba(P["white_stone"]))
        d.rounded_rectangle((bx0 + 1, by0 + 1, bx0 + bw - 2, by0 + bh - 2), radius=9, outline=rgba(P["plinth"]), width=3)
        d.line((bx0 + 6, by0 + 4, bx0 + bw - 7, by0 + 4), fill=rgba(P["white_stone_light"], 190), width=2)
        d.rounded_rectangle((bx0 + 7, by0 + 7, bx0 + bw - 8, by0 + bh - 8), radius=6, fill=rgba(P["soil"]))
        # 花坛土面柔影 + 独立牡丹立物（大花坛错落排两排）
        d.ellipse((bx0 + 10, cy - 4, bx0 + bw - 10, cy + bh * 0.3), fill=rgba((34, 50, 38), 80))
        variants = ["peony-main", "peony-pink", "peony-white"]
        if bw >= bh:
            n = max(1, int(bw / 58))
            for i in range(n):
                fx = bx0 + (i + 0.5) * bw / n + rng.uniform(-5, 5)
                fy = by1 - 5 + rng.uniform(-2, 3)
                add_standee(variants[(i + minx) % 3], fx, fy - (0 if i % 2 else 4))
                if bw > 150 and i % 2 == 1:
                    add_standee(variants[(i + 1) % 3], fx + rng.uniform(-12, 12), by0 + bh * 0.55)
        else:
            n = max(1, int(bh / 58))
            for i in range(n):
                fy = by0 + (i + 0.55) * bh / n + rng.uniform(-2, 2)
                add_standee(variants[(i + miny) % 3], cx + rng.uniform(-4, 4), fy)

    # 5e) 矮墙（CINING_PROPS kind=lowwall）：西院花障（绿篱 + 攀花）/ 东院低石栏（白石栏板 + 望柱）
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
        if "西" in title:
            # 西院花障：矮绿篱横段 + 转角（独立立物，底图只留地面柔影）
            add_standee("hedge-h", bx0 + bw / 2 - 4, by0 + bh + 4)
            add_standee("hosta", bx0 + bw / 2 + 16, by0 + bh - 2)
        else:
            # 东院低石栏：预制白石栏板整段（回纹/望柱/莲苞头），按组件底边锚定
            add_standee("rail", bx0 + bw / 2, by0 + bh - 2)
            add_standee("post", bx0 + bw + 10, by0 + bh - 2)

    # 5f) 残碑（stele）与石灯（lantern）
    for (c, r) in sorted(stele_cells):
        cx, cy = center(c, r)
        A.draw_contact_shadow(img, cx + 4, cy + 34, 30, 11, alpha=84)
        add_standee("stele", cx, cy + 34)

    for (c, r) in sorted(lantern_cells):
        cx, cy = center(c, r)
        A.draw_contact_shadow(img, cx + 4, cy + 34, 26, 10, alpha=88)
        add_standee("lantern", cx, cy + 34)

    # 5g) 海棠树（西盛花 / 东枯枝；北庭只有池中倒影）
    for t in trees:
        c, r = t["at"]
        cx, cy = c * S + S / 2, r * S + S * 0.72
        state = t["state"]
        if state == "reflection":
            continue
        # 树冠大柔影投在树根右下（暮春午后左上光）+ 根脚接触影
        A.draw_contact_shadow(img, cx + 18, cy + 10, 118, 38, alpha=68)
        A.draw_contact_shadow(img, cx, cy + 2, 50, 20, alpha=96)
        if (c, r) not in bed_member:
            d = ImageDraw.Draw(img)
            d.ellipse((cx - 34, cy - 14, cx + 34, cy + 12), fill=rgba(P["white_stone"]))
            d.ellipse((cx - 34, cy - 14, cx + 34, cy + 12), outline=rgba(P["plinth"]), width=3)
            d.ellipse((cx - 24, cy - 9, cx + 24, cy + 8), fill=rgba(P["soil"]))
        flip_tree = state == "bare"
        add_standee("tree-bloom" if state == "bloom" else "tree-bare", cx, cy, flip=flip_tree)
        # 红绸锚点（源 px）：挂在新海棠右侧/枯枝外侧低枝上（花瓣不遮住结）
        if state == "bloom":
            sx, sy = cx + 76, cy - 156
        else:
            sx, sy = cx - 78, cy - 146
        silk_anchors.append({"id": t["id"], "x": round(sx * 2), "y": round(sy * 2), "kind": state})

    # 5h) 半截檐（梦域碎片地标）：只放在可走、无水、非道具的院子格上
    used_eave: set[tuple[int, int]] = set()
    for i, (c, r, flip) in enumerate([(14, 56, False), (41, 49, True), (6, 35, False), (33, 13, True)]):
        if not (0 <= c < COLS and 0 <= r < ROWS):
            continue
        if (c, r) in walls or (c, r) in water or (c, r) in prop_kind or (c, r) in bed_member or (c, r) in tree_cells:
            # 找附近一个空的可走格
            fixed = False
            for dr in (-1, 1, -2, 2):
                for dc in (-1, 1, 0):
                    nc, nr = c + dc, r + dr
                    if 0 <= nc < COLS and 0 <= nr < ROWS and (nc, nr) not in walls and (nc, nr) not in water and (nc, nr) not in prop_kind and (nc, nr) not in tree_cells and terrain[nr][nc] in ('o', 'f', 's', 't', 'g'):
                        c, r = nc, nr
                        fixed = True
                        break
                if fixed:
                    break
            else:
                continue
        ex, ey = c * S + S / 2, r * S + S * 0.88
        A.draw_contact_shadow(img, ex + 6, ey + 2, 78, 18, alpha=82)
        add_standee("eave", ex, ey, flip=flip)
        used_eave.add((c, r))

    # 5i) 花境：草格上的玉簪/牡丹/芦苇（全部独立立物，底图不再画椭圆花丛）
    grass_rng = rng_for(0xC17A, 1)
    for (c, r) in sorted(grass_cells):
        if (c, r) in prop_kind or (c, r) in bed_member or (c, r) in used_eave or (c, r) in planter_cells:
            continue
        z = zone_of(zones, c, r)
        title = z["title"] if z else ""
        cx = c * S + S * 0.5 + grass_rng.uniform(-10, 10)
        cy = (r + 0.9) * S + grass_rng.uniform(-5, 4)
        if "西" in title or c < 20:
            pick = grass_rng.random()
            if pick < 0.42:
                add_standee("peony-pink" if grass_rng.random() < 0.5 else "peony-white", cx, cy)
            elif pick < 0.8:
                add_standee("hosta", cx, cy)
        else:
            pick = grass_rng.random()
            if pick < 0.38:
                add_standee("hosta", cx, cy)
            elif pick < 0.6:
                add_standee("reeds", cx, cy)

    # 5j) 水边芦苇
    for (c, r) in sorted(water):
        for dc, dr in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            nc, nr = c + dc, r + dr
            if (nc, nr) in water or (nc, nr) in walls:
                continue
            if 0 <= nc < COLS and 0 <= nr < ROWS and (nc, nr) not in gate_door_cells and rng.random() < 0.12:
                px = nc * S + (S - 6 if dc == -1 else 4 if dc == 1 else rng.randrange(8, S - 8))
                py = nr * S + (S - 6 if dr == -1 else 6 if dr == 1 else rng.randrange(8, S - 8))
                add_standee("reeds", px, py)
                break

    # 落瓣堆（贴地烘进底图，雾下）：西树根系南侧、东石院、南花圃
    for (px_, py_, pw_) in [(9.0 * S, 57.0 * S, 98), (43.2 * S, 59.2 * S, 86), (15.0 * S, 61.4 * S, 82), (30.6 * S, 61.2 * S, 82)]:
        bake_sprite("petals", px_, py_, width=pw_, alpha=220)

    if "--debug-art" in sys.argv:
        img.convert("RGB").crop((14*S,37*S,24*S,49*S)).save(PREVIEW / "dbg-after-decor.png")
    # ---- 6) 水面倒影（南池断桥池 + 北侧四狮庭水池两态）
    reflection, reflection_meta, north_pond, north = draw_reflection(water, trees, 20261219)
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    PREVIEW.mkdir(parents=True, exist_ok=True)
    save_webp_atomic(reflection, OUT_DIR / "reflection.webp", quality=90, method=6)
    save_webp_atomic(north["half"], OUT_DIR / "reflection-north-half.webp", quality=90, method=6)
    save_webp_atomic(north["whole"], OUT_DIR / "reflection-north-whole.webp", quality=92, method=6)
    # 北池红绸倒影锚点：右侧枯枝那一半（整树态时落在同一枝位）
    nc = (min(c for c, _ in north_pond) + max(c for c, _ in north_pond) + 1) / 2
    nr = (min(r for _, r in north_pond) + max(r for _, r in north_pond) + 1) / 2
    north_silk = {"x": round((nc + 1.6) * S * 2), "y": round((nr + 0.25) * S * 2), "kind": "reflection"}

    # ---- 7) 红绸 4 帧（36×34 独立贴片；运行时整帧换 texture，减弱动效停第 0 帧）
    FRAME_W, FRAME_H = 36, 34
    for f in range(4):
        patch = A.silk_patch(1.0, frame=f)
        frame = Image.new("RGBA", (FRAME_W, FRAME_H), (0, 0, 0, 0))
        frame.alpha_composite(patch, ((FRAME_W - patch.width) // 2, 2))
        save_webp_atomic(frame, OUT_DIR / f"silk-{f}.webp", quality=92, method=6)

    # ---- 8) 北庭池中红绸倒影锚点（北池右半、枯枝倒影上）
    refl_silk = north_silk

    # ---- 9) 整体淡淡日光/冷影（不盖字、不加黑角——白雾/战斗层各自处理）
    img = A.draw_light_wash(img, alpha=16)

    # ---- 10) 切块导出 8 块（24×18 格 @48px = 1152×864）
    blocks = []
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
    lines.append("/** 宫苑立物（树/牡丹/叠石/石灯/残碑/半截檐/绿篱/白石栏/芦苇等）：根底锚点世界 px。 */")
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
    lines.append("export const CINING_MAP_TILE = 96;")
    lines.append("export const CINING_MAP_COLS = 48;")
    lines.append("export const CINING_MAP_ROWS = 72;")
    lines.append("")
    lines.append("/** 水面连通块的外接格矩形 [c0,r0,c1,r1)（运行时画水纹用）。 */")
    lines.append("export const CINING_MAP_WATER_RECTS: readonly (readonly [number, number, number, number])[] = [")
    for w in water_rects:
        lines.append(f"  [{w[0]}, {w[1]}, {w[2]}, {w[3]}],")
    lines.append("];")
    lines.append("")
    lines.append("/** 南池（断桥池）海棠倒影贴片（RGBA，世界像素矩形；左半繁花右半枯枝）。 */")
    lines.append(f"export const CINING_MAP_REFLECTION = {json.dumps(reflection_meta)} as const;")
    lines.append("")
    lines.append("/** 北侧四狮庭水池倒影：`half` = 半繁花半枯枝（初始）；`whole` = 狮谜全通后合为整树。同一矩形。 */")
    lines.append(f"export const CINING_MAP_NORTH_REFLECTION = {{ ...{json.dumps(north['meta'])}, silk: {{ x: {refl_silk['x']}, y: {refl_silk['y']} }} }} as const;")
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
    lines.append("/** 红绸锚点（世界像素；含北庭池中倒影的落点）。 */")
    lines.append("export const CINING_MAP_SILK_ANCHORS: readonly { readonly id: string; readonly x: number; readonly y: number; readonly kind: string }[] = [")
    for a in silk_anchors:
        lines.append("  { " + ", ".join(f"{k}: {json.dumps(v)}" for k, v in a.items()) + " },")
    lines.append("  { " + ", ".join(f"{k}: {json.dumps(v)}" for k, v in {**refl_silk, "id": "tree.north"}.items()) + " },")
    lines.append("];")
    lines.append("")
    lines.append("/** 海棠树世界坐标（x/y = 树根脚底）；北庭只有倒影无实体树。 */")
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
    lines.append("/** 立物清单（按根底 y 由 garden 用 characterDepth 与角色同表排序；贴图源像素 = w/2 × h/2，整数 2× 显示）。 */")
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
        "draft": draft, "trees": trees, "zones": [z["id"] for z in zones],
        "waterRects": water_rects, "reflection": reflection_meta, "northReflection": north["meta"], "silkAnchors": silk_anchors,
        "halfEaves": sorted([f"{c},{r}" for (c, r) in used_eave]), "terrainSource": "draft" if draft else "C1",
        "standees": [{k: v for k, v in s.items() if not k.startswith("_")} for s in standees],
    }
    (PREVIEW / "cining-map-manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2))
    total = sum((OUT_DIR / f"terrain-{i}.webp").stat().st_size for i in range(8))
    print(f"[cining] {'DRAFT' if draft else 'C1'} terrain -> 8 blocks {BLOCK_W * S}x{BLOCK_H * S}, total {total / 1024:.0f} KB (webp)")
    print(f"[cining] reflection south {reflection.size} -> {reflection_meta}")
    print(f"[cining] reflection north half/whole {north['half'].size} -> {north['meta']}")
    print(f"[cining] standees {len(standees)}: " + ", ".join(f"{s['name']}@{s['col']},{s['row']}" for s in standees))
    print(f"[cining] meta -> {GEN_TS.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
