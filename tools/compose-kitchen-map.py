#!/usr/bin/env python3
"""Compose the 32x64 kitchen map from the B1/B2 raw stamps.

The ASCII in src/map/rooms/ch01-kitchen.ts stays the single collision source.
The output is visual only: 1536x3072 (48 px/tile, displayed at 2x = tileSize 96)
plus a pass check image.

Walls since 2026-10-31 have real thickness: every wall tile whose **south**
neighbour is walkable gets a vertical stone FACE (this is what the camera sees),
the rest get the CAP. Wall bands are >=2 tiles thick in the ASCII so the face
always has a row of its own and never paints over walkable floor.
"""
from __future__ import annotations

import json
import re
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageEnhance
from kitchen_finish import contact, floor_details, pool, wall_details

ROOT = Path(__file__).resolve().parents[1]
ROOM = ROOT / "src" / "map" / "rooms" / "ch01-kitchen.ts"
RAW = ROOT / "assets-src" / "map" / "ch01" / "kitchen-map" / "raw"
OUT = ROOT / "assets-src" / "map" / "ch01" / "kitchen-map"
PUBLIC = ROOT / "public" / "assets" / "img" / "map" / "ch01"
GEN_TS = ROOT / "src" / "map" / "rooms" / "ch01-kitchen-visual.gen.ts"
TILE = 48

rows = re.findall(r"^\s*'([.#~Po=]{32})',", ROOM.read_text(), re.M)
assert len(rows) == 64, f"ASCII rows: {len(rows)}"
cols = 32
W, H = cols * TILE, len(rows) * TILE

floor = Image.open(RAW / "floor-stone.png").convert("RGBA").resize((W, H), Image.LANCZOS)
canvas = floor.filter(ImageFilter.UnsharpMask(radius=1.6, percent=105, threshold=3))
floor_details(canvas, TILE)

# A wall top tile from the B1 wall cap: crop the stone top, not the gold rim.
wall_src = Image.open(RAW / "wall-cap.png").convert("RGBA")
wall_tile = wall_src.crop((240, 260, 700, 720)).resize((TILE, TILE), Image.LANCZOS)
# 墙面：同一块石头压暗 + 两道砖缝 + 底部接缝阴影，读起来是"立起来的墙"而不是"贴在地上的石板"。
face_src = wall_src.crop((300, 320, 700, 700)).resize((TILE, TILE), Image.LANCZOS)
face_rgb = Image.blend(face_src.convert("RGB"), Image.new("RGB", (TILE, TILE), (8, 12, 16)), 0.46)
face_tile = face_rgb.convert("RGBA")
fd = ImageDraw.Draw(face_tile)
for ratio in (0.34, 0.68):
    y = int(TILE * ratio)
    fd.line([(0, y), (TILE - 1, y)], fill=(0, 0, 0, 110), width=max(1, TILE // 22))
    fd.line([(0, y + 1), (TILE - 1, y + 1)], fill=(120, 140, 150, 40), width=1)
fd.line([(0, TILE - 1), (TILE - 1, TILE - 1)], fill=(0, 0, 0, 160), width=max(2, TILE // 14))


def is_wall(c: int, r: int) -> bool:
    if c < 0 or c >= cols or r < 0 or r >= len(rows):
        return True
    return rows[r][c] == "#"


wall_layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
for r, line in enumerate(rows):
    for c, ch in enumerate(line):
        if ch != "#":
            continue
        # 南邻可走 => 这一格是墙的可见立面；否则是墙顶。
        tile_img = face_tile if not is_wall(c, r + 1) else wall_tile
        wall_layer.alpha_composite(tile_img, (c * TILE, r * TILE))

wall_details(wall_layer, rows, TILE)
contact(canvas, wall_layer.getchannel('A'), 0, 0, 9)
canvas.alpha_composite(wall_layer)

# name -> (x tiles, y tiles, w tiles, h tiles, anchor)
placements = [
    ("gate.png", 14, 0, 4, 4, "bottom"),
    ("screen-1x2.png", 17, 5, 1, 2, "bottom"),
    ("stove.png", 3, 29, 3, 2, "bottom"),
    ("stove.png", 3, 35, 3, 2, "bottom"),
    ("stove.png", 3, 40, 3, 2, "bottom"),
    ("stove.png", 26, 29, 3, 2, "bottom"),
    ("stove.png", 26, 35, 3, 2, "bottom"),
    ("long-counter.png", 8, 24, 4, 2, "bottom"),
    ("meat-rack.png", 19, 24, 2, 2, "bottom"),
    ("shelf.png", 5, 5, 2, 2, "bottom"),
    ("cabinet.png", 27, 44, 2, 3, "bottom"),
    ("backdoor.png", 10, 62, 1, 2, "bottom"),
    ("haystack.png", 4, 44, 3, 3, "center"),
    ("crate.png", 24, 53, 1, 1, "center"),
    ("basket.png", 20, 55, 1, 1, "center"),
    ("basket.png", 9, 58, 1, 1, "center"),
    ("jar.png", 10, 58, 1, 1, "center"),
    ("water-vat.png", 11, 58, 1, 1, "center"),
]
# Both 4x10 stone islands are tiled from the 4x2 long-island stamp.
for y in (32, 34, 36, 38, 40):
    placements.append(("long-island.png", 8, y, 4, 2, "center"))
    placements.append(("long-island.png", 20, y, 4, 2, "center"))

# Each island has one continuous stone plinth instead of five detached boards.
for col in (8, 20):
    base = Image.new('L', (4*TILE, 10*TILE), 255)
    contact(canvas, base, col*TILE, 32*TILE, 7)
    canvas.paste((62, 43, 32, 255), (col*TILE, 32*TILE), base)

manifest: list[dict[str, object]] = []
for name, c, r, w, h, anchor in placements:
    src = Image.open(RAW / name).convert("RGBA")
    alpha = src.getchannel("A")
    bbox = alpha.getbbox()
    if bbox is None:
        continue
    obj = src.crop(bbox)
    target_w, target_h = w * TILE, h * TILE
    # Only the outermost wall column is visible from the aisle. Keep the lid
    # and firebox (right half of this stamp) on that column on both banks.
    if name == 'stove.png':
        if c >= cols // 2:
            obj = obj.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        scale = 2 * TILE / obj.width
    else:
        scale = min(target_w / obj.width, target_h / obj.height)
    new_w, new_h = max(1, round(obj.width * scale)), max(1, round(obj.height * scale))
    obj = obj.resize((new_w, new_h), Image.LANCZOS)
    x = c * TILE + (target_w - new_w) // 2
    y = r * TILE + (target_h - new_h) if anchor == "bottom" else r * TILE + (target_h - new_h) // 2
    # Keep the hot edge flush against the interaction aisle. No artwork underfoot.
    if name == 'stove.png':
        x = 6*TILE-new_w if c < cols//2 else 26*TILE
        pool(canvas, (6 if c < cols//2 else 26)*TILE, y+64, 174, 147, (255,109,28,255), 145)
    if name != 'long-island.png':
        contact(canvas, obj.getchannel('A'), x, y, 5)
    obj = ImageEnhance.Color(obj).enhance(1.18)
    obj = obj.filter(ImageFilter.UnsharpMask(radius=1, percent=85, threshold=4))
    canvas.alpha_composite(obj, (x, y))
    if name == 'stove.png':
        pool(canvas, x+(73 if c < cols//2 else 23), y+57, 43, 26, (255,119,25,255), 136)
    manifest.append({
        "file": name, "col": c, "row": r, "w": w, "h": h,
        "anchor": anchor, "x": x, "y": y, "renderW": new_w, "renderH": new_h,
    })

# ---------------------------------------------------------------- visual grid
#
# 2026-12-06 邮件 uid=241「空气墙」：碰撞（ASCII）和画面对不上，玩家被看不见的东西挡住。
# 合成脚本本来就是唯一知道「这一格画了什么」的地方，所以由它顺手产出一张**视觉格**：
#   '#' = 墙砖（composer 在这一格铺了墙顶/立面）
#   'P' = 道具（某个 stamp 覆盖了这一格 ≥ PROP_COVER 的面积：案台/灶台/柜子/门/草堆…）
#   '.' = 地面（没有道具，最多是洒了点污渍）
# `test/kitchen-airwall.test.ts` 拿它和 ASCII 对拍：挡路的格子必须是 '#'/'P'，
# 可走的格子不能是 '#'。ASCII 一改但地图没重合成，护栏立刻就红。
PROP_COVER = 0.6
cover = [[0.0] * cols for _ in range(len(rows))]
for item in manifest:
    px, py = int(item["x"]), int(item["y"])
    pw, ph = int(item["renderW"]), int(item["renderH"])
    for rr in range(len(rows)):
        for cc in range(cols):
            ox = max(0, min(px + pw, (cc + 1) * TILE) - max(px, cc * TILE))
            oy = max(0, min(py + ph, (rr + 1) * TILE) - max(py, rr * TILE))
            if ox > 0 and oy > 0:
                cover[rr][cc] = max(cover[rr][cc], ox * oy / (TILE * TILE))

visual_rows = []
for rr, line in enumerate(rows):
    out = ""
    for cc, ch in enumerate(line):
        if ch == "#":
            out += "#"
        elif cover[rr][cc] >= PROP_COVER:
            out += "P"
        else:
            out += "."
    visual_rows.append(out)
(OUT / "map-visual.txt").write_text("\n".join(visual_rows) + "\n")
(GEN_TS).write_text(
    "/**\n"
    " * 御膳房「视觉格」快照 —— 由 `tools/compose-kitchen-map.py` 生成，**不要手改**。\n"
    " *\n"
    " * 和 `ch01-kitchen.ts` 的 ASCII（碰撞真值）同尺寸逐格对拍：\n"
    " *   '#' = 这一格画的是墙砖；'P' = 画的是道具（案台/灶台/柜子/门/草堆/…）；\n"
    " *   '.' = 画的是地面。\n"
    " * `test/kitchen-airwall.test.ts` 用它守住「不要空气墙、不要穿墙」。\n"
    " * 重跑合成脚本会重新生成本文件；改了 ASCII 却没重合成 = 测试变红。\n"
    " */\n"
    "export const CH01_KITCHEN_VISUAL: readonly string[] = [\n"
    + "".join(f"  '{line}',\n" for line in visual_rows)
    + "];\n"
)

OUT.mkdir(parents=True, exist_ok=True)
PUBLIC.mkdir(parents=True, exist_ok=True)
canvas.convert("RGB").save(OUT / "map-final.png")
# 游戏里用的是 WebP：1536x3072 的 PNG 要 5-6 MB，WebP q88 大约 1.2 MB。
canvas.convert("RGB").save(PUBLIC / "kitchen.webp", "WEBP", quality=88, method=6)
(OUT / "map-manifest.json").write_text(json.dumps({
    "cols": cols, "rows": len(rows), "tile": TILE,
    "collision": "src/map/rooms/ch01-kitchen.ts",
    "placements": manifest,
}, ensure_ascii=False, indent=2))

# pass check: green walkable, red blocked; o is blocked.
check = Image.new("RGB", (W, H), (20, 20, 20))
d = ImageDraw.Draw(check)
for r, line in enumerate(rows):
    for c, ch in enumerate(line):
        color = (45, 160, 90) if ch in ".~P=" else (190, 55, 55)
        d.rectangle([c * TILE, r * TILE, (c + 1) * TILE - 1, (r + 1) * TILE - 1], fill=color)
check.save(OUT / "map-pass.png")

# 空气墙自检：挡路格必须有可见遮挡（墙砖或道具），可走格不能画成墙。
airwalls = [
    (c, r, rows[r][c])
    for r in range(len(rows))
    for c in range(cols)
    if rows[r][c] in "#o" and visual_rows[r][c] == "."
]
see_through = [
    (c, r)
    for r in range(len(rows))
    for c in range(cols)
    if rows[r][c] in ".~P=" and visual_rows[r][c] == "#"
]
print(
    f"map-final {W}x{H} (webp -> public/assets/img/map/ch01/kitchen.webp); "
    f"placements {len(manifest)}; tile {TILE}"
)
print(f"visual grid -> {GEN_TS.relative_to(ROOT)} / {OUT / 'map-visual.txt'}")
print(f"air walls (blocked but drawn as floor): {len(airwalls)} {airwalls[:12]}")
print(f"see-through (walkable but drawn as wall): {len(see_through)} {see_through[:12]}")
