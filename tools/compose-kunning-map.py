#!/usr/bin/env python3
"""坤宁宫宫苑底图 + 立物 + 运行时元数据合成（纯 Pillow、确定性、固定种子、无运行时 AI）。

读 `src/map/rooms/ch01-kunning.ts`（唯一真值）：
  - `KUNNING_ROOM_ASCII`（64×88 全开基准碰撞字符）
  - `KUNNING_TERRAIN`（64×88 地表码：x s o g f w b d t m）
  - `KUNNING_PROPS`（56 件立物：9 种 name（8 种 AI 生成 + draft-box 复用宝箱）+ 根底锚定格 [c,r] + 设计 px w/h）
  - `KUNNING_POINTS`（lions 六尊石狮座 → 底图烘焙石台）
  - `KUNNING_ZONES`（分区 → gen TS 的世界像素矩形）
  - `KUNNING_GATES`（门格 → 底图门槛石）

输出
----
  public/assets/img/map/ch01/kunning/terrain-0..19.webp          4 列 × 5 行；每块 768×864 源 px（16×18 格）
  public/assets/img/map/ch01/kunning/standees/<8 种>.webp        RGBA 透明 webp（2× 显示；draft-box 复用旧地图 chest_closed.png）
  src/world/kunning-map.gen.ts                                   运行时元数据（块/overhead/立物/水面/分区）
  .evidence/kunning-map/kunning-full.png + kunning-zoom-*.png    预览（≤3000px 长边）
  .evidence/kunning-map/map-manifest.json                        块数/尺寸/文件大小/视觉格检查

防空气墙契约（脚本内硬断言）：
  * 每个立物的 alpha 探针格必须落在 `#` 或 `o` 格上，绝不允许落在可走格；
  * 所有 `o` 格必须由 水体(terrain w) / 立物探针 / 六尊石狮座 覆盖（无隐形空气墙）；
  * 所有 `#` 格都进 draw_walls 绘制。
"""
from __future__ import annotations

import json
import math
import os
import re
import sys
from collections import deque
from pathlib import Path

from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).resolve().parent))
import cining_art as A  # noqa: E402
import kunning_art as KA  # noqa: E402
from cining_art import P, rgba, rng_for  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
ROOM_TS = ROOT / "src" / "map" / "rooms" / "ch01-kunning.ts"
OUT_DIR = ROOT / "public" / "assets" / "img" / "map" / "ch01" / "kunning"
STANDEE_DIR = OUT_DIR / "standees"
EVIDENCE = ROOT / ".evidence" / "kunning-map"
GEN_TS = ROOT / "src" / "world" / "kunning-map.gen.ts"

COLS, ROWS = 64, 88
CANVAS_ROWS = 90          # 4×5 块 = 64×90 格（rows 88–89 留空）
BLOCK_COLS, BLOCK_ROWS = 4, 5
BLOCK_W, BLOCK_H = 16, 18  # 每块 16×18 格 → 768×864 源 px
S = 48                    # 源 px/格（游戏 2× NEAREST 显示 = 96 设计 px/格）

STANDEE_KEY = {
    "rockery": "img.map.ch01.kunning.standee.rockery",
    "flowerbed": "img.map.ch01.kunning.standee.flowerbed",
    "stele": "img.map.ch01.kunning.standee.stele",
    "hedge": "img.map.ch01.kunning.standee.hedge",
    "lantern": "img.map.ch01.kunning.standee.lantern",
    "edict-pile": "img.map.ch01.kunning.standee.edictPile",
    "tree-bloom": "img.map.ch01.kunning.standee.treeBloom",
    "tree-bare": "img.map.ch01.kunning.standee.treeBare",
    # 2026-12-29 用户反馈：废稿匣不再手绘红箱，直接复用御膳房 / 慈宁宫同款宝箱素材（ChestView 同一张 chest_closed.png）。
    "draft-box": "img.ui.ch01.kitchen.chest.closed",
}

# 新立物由游戏素材大师（Seedream 5.5 → 透明 PNG → 裁切）产出，compose 不再重画；
# 这里只校验尺寸与 alpha，再把它们烘进 preview / 探针。源尺寸 = 设计 px ÷ 2。
STANDEE_SOURCE_SIZES = {
    "rockery": (144, 140),
    "flowerbed": (144, 92),
    "stele": (96, 140),
    "hedge": (144, 46),
    "lantern": (44, 92),
    "edict-pile": (144, 94),
    "tree-bloom": (144, 188),
    "tree-bare": (144, 188),
}
CHEST_CLOSED_PNG = ROOT / "public" / "assets" / "img" / "ui" / "ch01" / "kitchen" / "chest_closed.png"
CHEST_PROP_SRC = (94, 92)


def standee_image(name: str) -> Image.Image:
    """读取一张立物源图（RGBA）。draft-box 复用旧地图宝箱，其余读 AI 生成 webp（只读、不重写）。"""
    if name == "draft-box":
        chest = Image.open(CHEST_CLOSED_PNG).convert("RGBA")
        return chest.resize(CHEST_PROP_SRC, Image.LANCZOS)
    target = STANDEE_SOURCE_SIZES[name]
    path = STANDEE_DIR / f"{name}.webp"
    if not path.exists():
        raise SystemExit(f"缺少 AI 立物 {path}（应由游戏素材大师生成后入库）")
    im = Image.open(path).convert("RGBA")
    if im.size != target:
        raise SystemExit(f"立物 {name} 尺寸 {im.size} != {target}")
    if im.getchannel("A").getbbox() is None:
        raise SystemExit(f"立物 {name} alpha 为空")
    return im


# ------------------------------------------------------------------ 解析 TS 真值
def _bracket_block(text: str, start: int, open_ch: str, close_ch: str) -> str:
    depth = 0
    i = start
    in_str = None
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
    block = _bracket_block(text, m.end() - 1, "[", "]")
    return [a or b or c for a, b, c in re.findall(r"'([^']*)'|\"([^\"]*)\"|`([^`]*)`", block)]


def grab_object(text: str, name: str) -> str:
    m = re.search(rf"export const {name}\b[^=]*=\s*\{{", text)
    if not m:
        return ""
    return _bracket_block(text, m.end() - 1, "{", "}")


def grab_objects(text: str, name: str) -> list[str]:
    m = re.search(rf"export const {name}\b[^=]*=\s*\[", text)
    if not m:
        return []
    block = _bracket_block(text, m.end() - 1, "[", "]")
    return re.findall(r"\{[^{}]*\}", block)


def parse_room(text: str) -> dict:
    rows = [s for s in grab_array(text, "KUNNING_ROOM_ASCII") if len(s) == COLS]
    terrain = [s for s in grab_array(text, "KUNNING_TERRAIN") if len(s) == COLS]
    assert len(rows) == ROWS, f"KUNNING_ROOM_ASCII rows {len(rows)}"
    assert len(terrain) == ROWS, f"KUNNING_TERRAIN rows {len(terrain)}"
    props = []
    for obj in grab_objects(text, "KUNNING_PROPS"):
        mn = re.search(r"name:\s*'([^']+)'", obj)
        ma = re.search(r"at:\s*\[\s*(\d+)\s*,\s*(\d+)\s*\]", obj)
        mw = re.search(r"w:\s*(\d+)", obj)
        mh = re.search(r"h:\s*(\d+)", obj)
        mf = re.search(r"flip:\s*(true|false)", obj)
        if mn and ma and mw and mh:
            props.append({
                "name": mn.group(1),
                "at": [int(ma.group(1)), int(ma.group(2))],
                "w": int(mw.group(1)), "h": int(mh.group(1)),
                "flip": bool(mf and mf.group(1) == "true"),
            })
    points: dict = {}
    pobj = grab_object(text, "KUNNING_POINTS")
    for key in ("spawn", "ciningReturn", "frontPoolCenter", "innerGate", "yangxinGate",
                "eavesdrop", "eavesdropWall", "wastePile", "southWestSafe", "bossDefeatRespawn"):
        m = re.search(rf"{key}:\s*\[\s*(\d+)\s*,\s*(\d+)\s*\]", pobj)
        if m:
            points[key] = [int(m.group(1)), int(m.group(2))]
    lions = []
    m = re.search(r"lions:\s*\[", pobj)
    if m:
        block = _bracket_block(pobj, m.end() - 1, "[", "]")
        lions = [[int(a), int(b)] for a, b in re.findall(r"\[\s*(\d+)\s*,\s*(\d+)\s*\]", block)]
    points["lions"] = lions
    zones = []
    for obj in grab_objects(text, "KUNNING_ZONES"):
        mid = re.search(r"id:\s*'([^']+)'", obj)
        mti = re.search(r"title:\s*'([^']+)'", obj)
        mre = re.search(r"rect:\s*\[\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\]", obj)
        if mid and mre:
            zones.append({"id": mid.group(1), "title": mti.group(1) if mti else mid.group(1),
                          "rect": [int(mre.group(i)) for i in range(1, 5)]})
    gates: dict[str, list[tuple[int, int]]] = {}
    gobj = grab_object(text, "KUNNING_GATES")
    for key in ("inner", "yangxin", "ciningDoor", "moonWest", "moonEast", "outerGate"):
        m = re.search(rf"{key}:\s*\[", gobj)
        if not m:
            continue
        block = _bracket_block(gobj, m.end() - 1, "[", "]")
        gates[key] = [(int(a), int(b)) for a, b in re.findall(r"(\d+)\s*,\s*(\d+)", block)]
    return {"rows": rows, "terrain": terrain, "props": props, "points": points, "zones": zones, "gates": gates}


def save_webp_atomic(img: Image.Image, path: Path, **kwargs) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    img.save(tmp, "WEBP", **kwargs)
    os.replace(tmp, path)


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
    text = ROOM_TS.read_text()
    data = parse_room(text)
    rows: list[str] = data["rows"]
    terrain: list[str] = data["terrain"]
    props: list[dict] = data["props"]
    points = data["points"]
    zones = data["zones"]
    assert len(rows) == ROWS and all(len(r) == COLS for r in rows)
    assert len(terrain) == ROWS and all(len(r) == COLS for r in terrain)

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    STANDEE_DIR.mkdir(parents=True, exist_ok=True)
    EVIDENCE.mkdir(parents=True, exist_ok=True)

    # ---------------------------------------------------------- 0) 立物源图校验（8 张 AI 生成 + 复用旧地图宝箱）
    # 2026-12-29 用户反馈后不再由本脚本重画任何立物；摊棚已移除、draft-box 复用宝箱素材。
    standee_files = {}
    for name in list(STANDEE_SOURCE_SIZES) + ["draft-box"]:
        sp = standee_image(name)
        if name == "draft-box":
            src_file = CHEST_CLOSED_PNG
            standee_files[name] = {
                "file": str(src_file.relative_to(ROOT)), "width": sp.width, "height": sp.height,
                "bytes": src_file.stat().st_size, "reuses": "img.ui.ch01.kitchen.chest.closed",
            }
        else:
            path = STANDEE_DIR / f"{name}.webp"
            standee_files[name] = {"file": str(path.relative_to(ROOT)), "width": sp.width, "height": sp.height,
                                   "bytes": path.stat().st_size}
        assert sp.getchannel("A").getbbox() is not None, f"standee {name} empty alpha"

    # ---------------------------------------------------------- 1) 分类格
    walls: set[tuple[int, int]] = set()
    water: set[tuple[int, int]] = set()
    door_cells: set[tuple[int, int]] = set()
    grass_cells: set[tuple[int, int]] = set()
    for r in range(ROWS):
        for c in range(COLS):
            ch = rows[r][c]
            t = terrain[r][c]
            if ch == "#":
                walls.add((c, r))
            elif t == "w":
                water.add((c, r))
                assert ch == "o", f"water cell must be o: {c},{r} {ch}"
            if ch == "=" or t == "d":
                door_cells.add((c, r))
            if t == "g":
                grass_cells.add((c, r))
    # 门的 canonical 格是 '='；全部 '=' 都画门槛石
    gate_cells = {(c, r) for r in range(ROWS) for c in range(COLS) if rows[r][c] == "="}

    img = Image.new("RGBA", (COLS * S, CANVAS_ROWS * S), rgba(P["stone_dark"]))
    # 把底色铺到 rows 88–89（留空行，不参与碰撞/地表）

    # ---------------------------------------------------------- 2) 地面逐格
    for r in range(ROWS):
        for c in range(COLS):
            if (c, r) in walls or (c, r) in water:
                continue
            t = terrain[r][c]
            code = "t" if t == "b" else (t if t in "sotgfd" else ("o" if t == "m" else "s"))
            if t == "m":
                code = "m"
            x, y = c * S, r * S
            seed = 2000 + r * 97 + c * 31
            tile = A.ground_tile(code, c, r, seed)
            img.alpha_composite(tile, (x, y))

    # ---------------------------------------------------------- 3) 地面细节（落瓣 / 苔 / 路缘草）
    rng = rng_for(20261229, 1)
    decal = Image.new("RGBA", img.size, (0, 0, 0, 0))
    dd = ImageDraw.Draw(decal)
    for r in range(ROWS):
        for c in range(COLS):
            if (c, r) in walls or (c, r) in water:
                continue
            ch = rows[r][c]
            t = terrain[r][c]
            x, y = c * S, r * S
            if ch in "o" and t != "w":
                # 立物脚下的底土/铺地：轻苔 + 落瓣
                if rng.random() < 0.35:
                    gx, gy = x + rng.randrange(4, S - 14), y + rng.randrange(4, S - 8)
                    dd.ellipse((gx, gy, gx + rng.randrange(6, 15), gy + rng.randrange(3, 6)),
                               fill=rgba(P["moss"], rng.randrange(40, 90)))
                if rng.random() < 0.30:
                    for _ in range(rng.randrange(2, 6)):
                        px, py = x + rng.randrange(3, S - 4), y + rng.randrange(3, S - 4)
                        col = rng.choice([P["blossom"], P["blossom_light"], P["blossom_white"], P["peony_light"]])
                        dd.ellipse((px, py, px + rng.randrange(2, 5), py + rng.randrange(1, 3)), fill=rgba(col, rng.randrange(130, 220)))
                continue
            if t == "s" or t in "mtd":
                # 宫砖主路 / 廊下 / 台基：苔斑、落瓣、砖缘草
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    nc, nr = c + dx, r + dy
                    if 0 <= nc < COLS and 0 <= nr < ROWS and terrain[nr][nc] in ("g", "f"):
                        for _ in range(3):
                            if dx == 1:
                                bx, by = x + S - 2, y + rng.randrange(2, S)
                            elif dx == -1:
                                bx, by = x + 2, y + rng.randrange(2, S)
                            elif dy == 1:
                                bx, by = x + rng.randrange(2, S), y + S - 2
                            else:
                                bx, by = x + rng.randrange(2, S), y + 2
                            dd.line((bx, by, bx + rng.randrange(-2, 3), by - rng.randrange(2, 5)),
                                    fill=rgba(P["grass"], rng.randrange(140, 220)))
                if rng.random() < 0.32:
                    gx, gy = x + rng.randrange(4, S - 14), y + rng.randrange(4, S - 8)
                    dd.ellipse((gx, gy, gx + rng.randrange(6, 16), gy + rng.randrange(3, 7)), fill=rgba(P["moss"], rng.randrange(38, 90)))
                if t == "s" and rng.random() < 0.25:
                    for _ in range(rng.randrange(2, 5)):
                        px, py = x + rng.randrange(2, S - 4), y + rng.randrange(2, S - 4)
                        col = rng.choice([P["blossom"], P["blossom_light"], P["peony_light"], P["blossom_white"]])
                        dd.ellipse((px, py, px + rng.randrange(2, 5), py + rng.randrange(1, 3)), fill=rgba(col, rng.randrange(130, 220)))
                if t == "m" and r % 4 == 0 and (c + r // 4) % 2 == 0:
                    cx0, cy0 = x + S / 2, y + S / 2
                    dd.ellipse((cx0 - 13, cy0 - 13, cx0 + 13, cy0 + 13), outline=rgba(P["corridor_light"], 140), width=2)
                    dd.ellipse((cx0 - 7, cy0 - 7, cx0 + 7, cy0 + 7), outline=rgba(P["corridor_light"], 110), width=1)
                    for k in range(4):
                        a = math.pi / 4 + k * math.pi / 2
                        dd.ellipse((cx0 + math.cos(a) * 10 - 2.4, cy0 + math.sin(a) * 10 - 2.4,
                                    cx0 + math.cos(a) * 10 + 2.4, cy0 + math.sin(a) * 10 + 2.4), fill=rgba(P["corridor_light"], 120))
                if t == "t" and rng.random() < 0.28:
                    for _ in range(rng.randrange(1, 4)):
                        px, py = x + rng.randrange(2, S - 6), y + rng.randrange(2, S - 6)
                        col = rng.choice([P["blossom_light"], P["blossom"], P["peony_light"]])
                        dd.ellipse((px, py, px + rng.randrange(2, 4), py + rng.randrange(1, 3)), fill=rgba(col, rng.randrange(100, 190)))
            elif t == "f":
                # 花径：更密的落瓣（海棠粉 / 牡丹 / 白）
                for _ in range(rng.randrange(4, 11)):
                    px, py = x + rng.randrange(2, S - 5), y + rng.randrange(2, S - 4)
                    col = rng.choice([P["blossom"], P["blossom_light"], P["peony_light"], P["peony"], P["blossom_white"], KA.K["hydrangea_pale"]])
                    dd.ellipse((px, py, px + rng.randrange(2, 5), py + rng.randrange(1, 4)), fill=rgba(col, rng.randrange(150, 235)))
                if rng.random() < 0.3:
                    gx, gy = x + rng.randrange(4, S - 14), y + rng.randrange(4, S - 8)
                    dd.ellipse((gx, gy, gx + rng.randrange(8, 16), gy + rng.randrange(3, 6)), fill=rgba(P["moss"], rng.randrange(45, 95)))
            elif t == "g":
                # 草土：野花 / 细草 / 落叶
                for _ in range(rng.randrange(2, 5)):
                    px, py = x + rng.randrange(3, S - 4), y + rng.randrange(3, S - 4)
                    col = rng.choice([P["blossom_white"], (228, 206, 122), P["peony_light"], P["leaf_light"]])
                    dd.ellipse((px, py, px + rng.randrange(2, 4), py + rng.randrange(1, 3)), fill=rgba(col, rng.randrange(170, 230)))
                for _ in range(3):
                    bx, by = x + rng.randrange(3, S - 4), y + rng.randrange(6, S - 3)
                    dd.line((bx, by, bx + rng.randrange(-2, 3), by - rng.randrange(4, 9)), fill=rgba(P["grass_light"], rng.randrange(130, 200)), width=1)
            elif t == "b":
                if rng.random() < 0.22:
                    gx, gy = x + rng.randrange(4, S - 14), y + rng.randrange(4, S - 8)
                    dd.ellipse((gx, gy, gx + rng.randrange(6, 12), gy + rng.randrange(2, 5)), fill=rgba(P["moss"], rng.randrange(35, 75)))
                if rng.random() < 0.30:
                    for _ in range(rng.randrange(1, 4)):
                        px, py = x + rng.randrange(2, S - 5), y + rng.randrange(2, S - 5)
                        dd.ellipse((px, py, px + rng.randrange(2, 4), py + rng.randrange(1, 3)),
                                   fill=rgba(rng.choice([P["blossom_light"], P["blossom"]]), rng.randrange(110, 190)))
    img.alpha_composite(decal)

    # ---------------------------------------------------------- 4) 水面（泉池，裁剪到池区加速）
    if water:
        wc0 = min(c for c, _ in water); wc1 = max(c for c, _ in water)
        wr0 = min(r for _, r in water); wr1 = max(r for _, r in water)
        x0, y0, x1, y1 = (wc0 - 3) * S, (wr0 - 3) * S, (wc1 + 4) * S, (wr1 + 4) * S
        sub = Image.new("RGBA", (x1 - x0, y1 - y0), (0, 0, 0, 0))
        A.draw_water_region(sub, water, S, origin=(-x0, -y0), seed=29)
        A.draw_bank_edges(sub, water, S, origin=(-x0, -y0), seed=29)
        img.alpha_composite(sub, (x0, y0))

    # ---------------------------------------------------------- 5) 石狮石台（先于墙体烘焙，保持墙缘干净）
    for (c, r) in points.get("lions", []):
        cx, cy = c * S + S / 2, r * S + S / 2
        A.draw_contact_shadow(img, cx, cy + 6, 24, 8, alpha=104)
        d = ImageDraw.Draw(img)
        d.ellipse((cx - 22, cy - 19, cx + 22, cy + 22), fill=rgba(P["white_stone"]))
        d.ellipse((cx - 22, cy - 19, cx + 22, cy + 22), outline=rgba(P["plinth"]), width=3)
        d.ellipse((cx - 17, cy - 14, cx + 17, cy + 17), fill=rgba(P["terrace"]))
        d.ellipse((cx - 17, cy - 14, cx + 17, cy + 17), outline=rgba(P["terrace_light"], 190), width=1)
        for k in range(8):
            a = math.tau * k / 8
            px, py = cx + math.cos(a) * 13.5, cy + 1.5 + math.sin(a) * 11
            d.ellipse((px - 1.8, py - 1.6, px + 1.8, py + 1.6), fill=rgba(P["gold"], 210))
        d.ellipse((cx - 9, cy - 6, cx + 9, cy + 8), fill=rgba(P["white_stone_light"], 225))
        d.ellipse((cx - 6, cy - 4, cx + 6, cy + 5), outline=rgba(P["gold"], 180), width=1)

    # ---------------------------------------------------------- 6) 宫墙 / 金瓦 / 朱墙
    deep_walls: set[tuple[int, int]] = set()
    dist_wall: dict[tuple[int, int], int] = {}
    q: deque = deque()
    for (c, r) in walls:
        if any((c + dc, r + dr) not in walls for dc, dr in ((1, 0), (-1, 0), (0, 1), (0, -1))):
            dist_wall[(c, r)] = 1
            q.append((c, r))
    while q:
        c, r = q.popleft()
        nd = dist_wall[(c, r)] + 1
        for dc, dr in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            n = (c + dc, r + dr)
            if n in walls and n not in dist_wall:
                dist_wall[n] = nd
                q.append(n)
    deep_walls = {cell for cell, dd in dist_wall.items() if dd >= 3}
    A.draw_walls(img, walls, S, doors=set(), deep=deep_walls, seed=29)

    # 门槛石（所有 `=` 门格）
    for (c, r) in sorted(gate_cells):
        tile = A.threshold_tile(7000 + r * 97 + c * 31)
        img.alpha_composite(tile, (c * S, r * S))

    # ---------------------------------------------------------- 7) 立物登记（探针必须落在 # / o）
    standees: list[dict] = []
    standee_warning: list[str] = []
    covered_by_standee: set[tuple[int, int]] = set()
    import numpy as _np

    for prop in props:
        name = prop["name"]
        c, r = prop["at"]
        sp = standee_image(name)
        sw, sh = sp.size
        assert prop["w"] == sw * 2 and prop["h"] == sh * 2, f"prop {name}@{c},{r} size mismatch {prop['w']}x{prop['h']} vs {sw}x{sh}"
        w_tiles = int(sw / S + 0.5)
        if w_tiles == 1:
            x_src = (c + 0.5) * S
        elif w_tiles == 2:
            x_src = c * S
        elif w_tiles == 3:
            x_src = (c + 0.5) * S
        elif w_tiles == 4:
            x_src = (c + 1) * S
        else:
            raise ValueError(f"unsupported width {sw}")
        y_src = (r + 1) * S
        alpha_src = sp.getchannel("A")
        if prop.get("flip"):
            alpha_src = alpha_src.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        left, top = x_src - sw / 2, y_src - sh
        am = _np.array(alpha_src)
        probes: list[dict] = []
        for rr in range(max(0, int(math.floor(top / S))), min(ROWS - 1, int((y_src - 1) // S)) + 1):
            for cc in range(max(0, int(math.floor(left / S))), min(COLS - 1, int((left + sw - 1) // S)) + 1):
                lx0 = max(0, int(round(cc * S - left)))
                lx1 = min(sw, int(round((cc + 1) * S - left)))
                ly0 = max(0, int(round(rr * S - top)))
                ly1 = min(sh, int(round((rr + 1) * S - top)))
                if lx1 <= lx0 or ly1 <= ly0:
                    continue
                cell_a = am[ly0:ly1, lx0:lx1]
                wgt = float((cell_a > 24).sum()) / float(S * S)
                if wgt >= 0.05:
                    probes.append({"col": cc, "row": rr, "weight": round(min(1.5, wgt), 3)})
        probes.sort(key=lambda p: p["weight"], reverse=True)
        probes = probes[:36]
        for p in probes:
            if rows[p["row"]][p["col"]] not in "#o":
                standee_warning.append(f"standee {name}@{c},{r} probe spills to walkable {p['col']},{p['row']}={rows[p['row']][p['col']]}")
            covered_by_standee.add((p["col"], p["row"]))
        standees.append({
            "name": name, "key": STANDEE_KEY[name],
            "x": int(round(x_src * 2)), "y": int(round(y_src * 2)),
            "w": sw * 2, "h": sh * 2,
            "col": c, "row": r,
            "flip": bool(prop.get("flip")),
            "probes": probes,
        })
        # 底图接触影 + 树下落瓣
        A.draw_contact_shadow(img, x_src, y_src - 5, sw * 0.42, max(5.0, sw * 0.085), alpha=72)
        if name == "tree-bloom":
            dr = ImageDraw.Draw(img)
            for _ in range(16):
                px = x_src + rng.uniform(-sw * 0.55, sw * 0.55)
                py = y_src + rng.uniform(-10, 12)
                rx = rng.uniform(2.0, 4.2)
                dr.ellipse((px - rx, py - rx * 0.6, px + rx, py + rx * 0.6),
                           fill=rgba(rng.choice([P["blossom"], P["blossom_light"], P["blossom_white"]]), rng.randrange(150, 220)))
    if standee_warning:
        print("[kunning] STANDEE PROBE PROBLEMS:")
        for w in standee_warning:
            print("   -", w)
        raise SystemExit(1)

    # 覆盖检查：每个 o 格 = 水 / 立物探针 / 石狮座
    lion_cells = {(c, r) for c, r in points.get("lions", [])}
    uncovered = []
    for r in range(ROWS):
        for c in range(COLS):
            if rows[r][c] == "o" and (c, r) not in water and (c, r) not in covered_by_standee and (c, r) not in lion_cells:
                uncovered.append((c, r))
    if uncovered:
        print("[kunning] uncovered o cells (airwall risk):", uncovered, "count", len(uncovered))
        raise SystemExit(1)

    # ---------------------------------------------------------- 8) 日光洗色
    img = A.draw_light_wash(img, alpha=16)

    # ---------------------------------------------------------- 9) 切块导出 20 块（16×18 格 = 768×864 源 px）
    full_rgb = img.convert("RGB")
    blocks = []
    for br in range(BLOCK_ROWS):
        for bc in range(BLOCK_COLS):
            idx = br * BLOCK_COLS + bc
            box = (bc * BLOCK_W * S, br * BLOCK_H * S, (bc + 1) * BLOCK_W * S, (br + 1) * BLOCK_H * S)
            block = full_rgb.crop(box)
            assert block.size == (BLOCK_W * S, BLOCK_H * S), block.size
            save_webp_atomic(block, OUT_DIR / f"terrain-{idx}.webp", quality=92, method=6)
            blocks.append({
                "index": idx, "key": f"img.map.ch01.kunning.terrain{idx}",
                "url": f"assets/img/map/ch01/kunning/terrain-{idx}.webp",
                "col": bc * BLOCK_W, "row": br * BLOCK_H, "cols": BLOCK_W, "rows": BLOCK_H,
                "w": BLOCK_W * 96, "h": BLOCK_H * 96,
            })

    # ---------------------------------------------------------- 10) overhead 墙格段（供墙体纵深遮挡）
    overhead_runs: list[dict] = []
    active_overhead: dict[tuple[int, int, int], dict] = {}
    for r in range(ROWS):
        seen_keys: set[tuple[int, int, int]] = set()
        c = 0
        while c < COLS:
            if (c, r) not in walls:
                c += 1
                continue
            c0 = c
            while c < COLS and (c, r) in walls:
                c += 1
            c1 = c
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
                    active_overhead[run_key]["rows"] += 1
                    active_overhead[run_key]["bottomY"] = (r + 1) * S * 2
                    continue
                block_col = (bc0 // BLOCK_W) * BLOCK_W
                block_row = (r // BLOCK_H) * BLOCK_H
                active_overhead[run_key] = {
                    "index": block_index,
                    "key": f"img.map.ch01.kunning.terrain{block_index}",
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
                    "rows": 1,
                    "bottomY": (r + 1) * S * 2,
                }
        for run_key in [k for k in active_overhead if k not in seen_keys]:
            overhead_runs.append(active_overhead.pop(run_key))
    overhead_runs.extend(active_overhead.values())
    overhead_runs.sort(key=lambda o: (o["row"], o["col"]))

    # ---------------------------------------------------------- 11) 水面矩形（连通块外接格）
    water_rects = []
    for comp in biggest_components(water, min_size=1):
        min_c = min(c for c, _ in comp); max_c = max(c for c, _ in comp)
        min_r = min(r for _, r in comp); max_r = max(r for _, r in comp)
        water_rects.append([min_c, min_r, max_c + 1, max_r + 1])
    water_rects.sort()

    # ---------------------------------------------------------- 12) 生成 src/world/kunning-map.gen.ts
    L: list[str] = []
    a = L.append
    a("/**")
    a(" * 坤宁宫宫苑运行时元数据 —— 由 `tools/compose-kunning-map.py` 生成，**不要手改**。")
    a(" *")
    a(" * 源数据来自 `src/map/rooms/ch01-kunning.ts`：KUNNING_ROOM_ASCII + KUNNING_TERRAIN +")
    a(" * KUNNING_PROPS / KUNNING_POINTS.lions / KUNNING_ZONES / KUNNING_GATES。")
    a(" * 坐标：`col/row` 零基格；`x/y/w/h` 为世界设计像素（96/格，与 RoomDef.tileSize 一致；源 px ×2）。")
    a(" */")
    a("")
    a("export interface KunningMapBlock {")
    a("  readonly index: number;")
    a("  readonly key: string;")
    a("  readonly url: string;")
    a("  readonly col: number;")
    a("  readonly row: number;")
    a("  readonly cols: number;")
    a("  readonly rows: number;")
    a("  readonly w: number;")
    a("  readonly h: number;")
    a("}")
    a("")
    a("/** 立物不透明覆盖格（col/row 零基格，weight=该格被不透明像素覆盖的比例），供白雾/遮挡收敛。 */")
    a("export interface KunningMapStandeeProbe {")
    a("  readonly col: number;")
    a("  readonly row: number;")
    a("  readonly weight: number;")
    a("}")
    a("")
    a("/** 立物（9 种 56 件：8 种 AI 生成 webp + draft-box 复用旧地图宝箱）：根底锚点世界 px；默认源像素 ×2 整数显示。 */")
    a("export interface KunningMapStandee {")
    a("  readonly name: string;")
    a("  readonly key: string;")
    a("  readonly x: number;")
    a("  readonly y: number;")
    a("  readonly w: number;")
    a("  readonly h: number;")
    a("  readonly col: number;")
    a("  readonly row: number;")
    a("  readonly flip: boolean;")
    a("  readonly probes: readonly KunningMapStandeeProbe[];")
    a("}")
    a("")
    a("/** 高处屋檐/墙体段：`sx/sy/sw/sh` 是所属底图纹理的源像素矩形；`x/y/w/h` 是世界设计像素矩形；")
    a(" *  `bottomY` 是该墙行底缘（世界设计 y），运行时用 characterDepth 与立物/角色同表排序。 */")
    a("export interface KunningMapOverhead {")
    a("  readonly index: number;")
    a("  readonly key: string;")
    a("  readonly sx: number;")
    a("  readonly sy: number;")
    a("  readonly sw: number;")
    a("  readonly sh: number;")
    a("  readonly x: number;")
    a("  readonly y: number;")
    a("  readonly w: number;")
    a("  readonly h: number;")
    a("  readonly col: number;")
    a("  readonly row: number;")
    a("  readonly cols: number;")
    a("  readonly rows: number;")
    a("  readonly bottomY: number;")
    a("}")
    a("")
    a("export const KUNNING_MAP_BLOCKS: readonly KunningMapBlock[] = [")
    for b in blocks:
        a("  { " + ", ".join(f"{k}: {json.dumps(v)}" for k, v in b.items()) + " },")
    a("];")
    a("")
    a("export const KUNNING_MAP_OVERHEAD: readonly KunningMapOverhead[] = [")
    for o in overhead_runs:
        a("  { " + ", ".join(f"{k}: {json.dumps(v)}" for k, v in o.items()) + " },")
    a("];")
    a("")
    a("export const KUNNING_MAP_TILE = 96;")
    a("export const KUNNING_MAP_COLS = 64;")
    a("export const KUNNING_MAP_ROWS = 88;")
    a("")
    a("/** 水面连通块的外接格矩形 [c0,r0,c1,r1)（运行时画水纹动效用；池外无水体）。 */")
    a("export const KUNNING_MAP_WATER_RECTS: readonly (readonly [number, number, number, number])[] = [")
    for w in water_rects:
        a(f"  [{w[0]}, {w[1]}, {w[2]}, {w[3]}],")
    a("];")
    a("")
    a("/** 10 个分区（世界像素矩形 [x0,y0,x1,y1]；未探索剪影按它画双线轮廓）。 */")
    a("export const KUNNING_MAP_ZONES: readonly { readonly id: string; readonly title: string; readonly rect: readonly [number, number, number, number] }[] = [")
    for z in zones:
        c0, r0, c1, r1 = z["rect"]
        a(f"  {{ id: {json.dumps(z['id'], ensure_ascii=False)}, title: {json.dumps(z['title'], ensure_ascii=False)}, rect: [{c0 * 96}, {r0 * 96}, {(c1 + 1) * 96}, {(r1 + 1) * 96}] }},")
    a("];")
    a("")
    a("/** 立物清单（按根底 y 由 garden 用 characterDepth 与角色同表排序；源像素 ×2 显示；探针只落在 # / o 格）。 */")
    a("export const KUNNING_MAP_STANDEES: readonly KunningMapStandee[] = [")
    for s in standees:
        probes_s = ", ".join(f"{{ col: {p['col']}, row: {p['row']}, weight: {p['weight']} }}" for p in s["probes"])
        a(f"  {{ name: {json.dumps(s['name'])}, key: {json.dumps(s['key'])}, x: {s['x']}, y: {s['y']}, w: {s['w']}, h: {s['h']}, "
          f"col: {s['col']}, row: {s['row']}, flip: {'true' if s['flip'] else 'false'}, probes: [{probes_s}] }},")
    a("];")
    a("")
    GEN_TS.write_text("\n".join(L) + "\n")

    # ---------------------------------------------------------- 13) 预览（≤3000px 长边；把立物按运行时 2× 显示叠上供肉眼检查）
    preview_src = full_rgb.convert("RGBA")
    for prop in props:
        name = prop["name"]
        c, r = prop["at"]
        sp = standee_image(name)
        sw, sh = sp.size
        w_tiles = int(sw / S + 0.5)
        x_src = (c + 0.5) * S if w_tiles in (1, 3) else (c * S if w_tiles == 2 else (c + 1) * S)
        y_src = (r + 1) * S
        preview_src.alpha_composite(sp, (int(round(x_src - sw / 2)), int(round(y_src - sh))))
    full = preview_src.crop((0, 0, COLS * S, ROWS * S)).convert("RGB")
    fw, fh = full.size
    scale = min(1.0, 2980.0 / max(fw, fh))
    full.resize((int(fw * scale), int(fh * scale)), Image.LANCZOS).save(EVIDENCE / "kunning-full.png")

    def zoom(name: str, c0: int, r0: int, c1: int, r1: int, scale: float = 1.0):
        crop = full.crop((c0 * S, r0 * S, c1 * S, r1 * S))
        if scale != 1.0:
            crop = crop.resize((int(crop.width * scale), int(crop.height * scale)), Image.NEAREST)
        crop.save(EVIDENCE / f"kunning-zoom-{name}.png")

    zoom("south", 4, 72, 60, 88, 1.0)
    zoom("forecourt", 18, 14, 46, 63, 1.0)
    zoom("west", 4, 32, 22, 76, 1.0)
    zoom("east", 42, 16, 64, 64, 1.0)
    zoom("pool", 22, 34, 42, 54, 1.5)

    # ---------------------------------------------------------- 14) manifest
    block_sizes = []
    for b in blocks:
        p = ROOT / "public" / b["url"]
        block_sizes.append({"index": b["index"], "file": b["url"], "bytes": p.stat().st_size,
                            "w": BLOCK_W * S, "h": BLOCK_H * S})
    walkable = sum(1 for r in range(ROWS) for c in range(COLS) if rows[r][c] in ".~P=")
    manifest = {
        "tile": S, "cols": COLS, "rows": ROWS, "blockCols": BLOCK_COLS, "blockRows": BLOCK_ROWS,
        "blockTiles": [BLOCK_W, BLOCK_H], "blockSourcePx": [BLOCK_W * S, BLOCK_H * S],
        "blockDesignPx": [BLOCK_W * 96, BLOCK_H * 96],
        "blocks": block_sizes,
        "blocksTotalBytes": sum(b["bytes"] for b in block_sizes),
        "standees": standee_files,
        "standeeCount": len(standees),
        "overheadRuns": len(overhead_runs),
        "waterRects": water_rects,
        "zones": [z["id"] for z in zones],
        "checks": {
            "asciiRows": len(rows), "walkableCells": walkable, "wallCells": len(walls), "waterCells": len(water),
            "oCells": sum(1 for r in range(ROWS) for c in range(COLS) if rows[r][c] == "o"),
            "standeeProbesOnWalkable": len(standee_warning),
            "uncoveredOCells": len(uncovered),
            "source": "src/map/rooms/ch01-kunning.ts",
        },
        "preview": {"full": "kunning-full.png", "zoom": ["south", "forecourt", "west", "east", "pool"]},
    }
    (EVIDENCE / "map-manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2))
    print(f"[kunning] 20 blocks -> {OUT_DIR} (tile {BLOCK_W * S}x{BLOCK_H * S} src px; rows 88-89 blank)")
    print(f"[kunning] blocks total {manifest['blocksTotalBytes'] / 1024:.0f} KB; 8 AI standees in {STANDEE_DIR}")
    print(f"[kunning] standees {len(standees)} ({len(covered_by_standee)} probe cells all on #/o); overhead {len(overhead_runs)} runs; water rects {len(water_rects)}")
    print(f"[kunning] gen -> {GEN_TS.relative_to(ROOT)}; manifest -> {(EVIDENCE / 'map-manifest.json').relative_to(ROOT)}")


if __name__ == "__main__":
    main()
