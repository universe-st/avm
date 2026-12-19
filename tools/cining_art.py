#!/usr/bin/env python3
"""慈宁宫宫苑的程序化像素画库（纯 Pillow、确定性、无 AI 生成）。

设计口径
--------
* 一格 = 48 源像素，游戏里 2× 显示（96 设计 px）；纹理 NEAREST，禁止非整数缩放。
* 画的是**正交俯视**：地砖、水面、墙顶是正交的；墙的南/东/西侧用一条窄立面
  （与御膳房同样的做法）读出「朱墙 + 金琉璃檐」，不做透视。
* 颜色从 `docs/ART-STYLE.md` 的国风调色派生：青灰宫砖、朱墙、鎏金檐、苔绿、
  玉青池水、牡丹粉白、枯枝褐。矿工猩红不进入环境。
* 所有随机都走 `rng_for(seed, ...)`，同一个 seed 每次结果一致。

这个文件只提供「怎么画」；`compose-cining-map.py` 读 C1 地图数据负责摆位。
"""
from __future__ import annotations

import math
import random
from collections import deque
from typing import Sequence

from PIL import Image, ImageDraw, ImageFilter

TILE = 48

P = {
    "joint": (64, 72, 70, 255),
    "joint_light": (132, 138, 132, 255),
    "stone": (120, 127, 124),
    "stone_alt": (112, 119, 116),
    "stone_light": (150, 156, 148),
    "stone_dark": (86, 93, 90),
    "old": (132, 122, 106),
    "old_alt": (122, 113, 98),
    "old_light": (158, 148, 128),
    "path": (138, 127, 112),
    "path_alt": (124, 114, 101),
    "path_light": (170, 158, 136),
    "terrace": (146, 146, 136),
    "terrace_alt": (134, 136, 127),
    "terrace_light": (182, 180, 166),
    "corridor": (114, 120, 118),
    "corridor_alt": (104, 110, 108),
    "corridor_light": (144, 148, 142),
    "soil": (92, 82, 66),
    "grass": (88, 108, 76),
    "grass_dark": (60, 82, 58),
    "grass_light": (118, 140, 92),
    "moss": (78, 104, 68),
    "moss_light": (108, 132, 84),
    "wall": (142, 56, 46),
    "wall_light": (178, 82, 66),
    "wall_dark": (96, 38, 34),
    "plinth": (116, 120, 112),
    "plinth_light": (152, 154, 142),
    "gold": (150, 112, 52),
    "gold_light": (214, 172, 92),
    "gold_dark": (92, 64, 28),
    "roof_shadow": (58, 46, 30),
    "white_stone": (166, 166, 152),
    "white_stone_light": (200, 198, 182),
    "water_deep": (24, 50, 58),
    "water": (42, 80, 86),
    "water_shallow": (88, 132, 122),
    "water_light": (150, 190, 172),
    "foam": (190, 206, 188),
    "bark": (72, 54, 42),
    "bark_dark": (48, 36, 30),
    "bark_light": (108, 86, 66),
    "leaf_dark": (38, 62, 44),
    "leaf": (58, 88, 58),
    "leaf_light": (94, 124, 76),
    "blossom_dark": (168, 94, 110),
    "blossom": (214, 140, 154),
    "blossom_light": (242, 194, 204),
    "blossom_white": (248, 232, 228),
    "peony_dark": (150, 62, 88),
    "peony": (206, 108, 132),
    "peony_light": (240, 174, 190),
    "peony_white": (246, 224, 220),
    "silk": (168, 40, 38),
    "silk_light": (220, 78, 62),
    "silk_dark": (110, 24, 26),
    "rock": (104, 110, 106),
    "rock_light": (146, 150, 142),
    "rock_dark": (68, 74, 72),
    "lantern": (232, 178, 100),
}


def rgba(color: Sequence[int], alpha: int | None = None) -> tuple[int, int, int, int]:
    if len(color) == 4:
        return (int(color[0]), int(color[1]), int(color[2]), int(color[3]))
    return (int(color[0]), int(color[1]), int(color[2]), 255 if alpha is None else int(alpha))


def rng_for(seed: int, *parts: int) -> random.Random:
    h = seed & 0xFFFFFFFF
    for part in parts:
        h = (h * 1664525 + (int(part) & 0xFFFFFFFF) + 1013904223) & 0xFFFFFFFF
    return random.Random(h)


def jitter(color: Sequence[int], amount: int, rng: random.Random) -> tuple[int, int, int]:
    d = rng.randrange(-amount, amount + 1)
    return (max(0, min(255, color[0] + d)), max(0, min(255, color[1] + d)), max(0, min(255, color[2] + d)))


# ------------------------------------------------------------------ 地砖
def _brick_grid(d: ImageDraw.ImageDraw, size: int, bw: int, bh: int,
                base: Sequence[int], alt: Sequence[int], light: Sequence[int],
                joint: Sequence[int], rng: random.Random, *, stagger: bool = True,
                inset: int = 0) -> None:
    """铺错缝砖。每块砖的接缝落在砖块边缘（上/左受光，下/右压暗）。"""
    rows = size // bh + 2
    cols = size // bw + 2
    for row in range(rows):
        y = row * bh
        offset = (bw // 2 if row % 2 else 0) if stagger else 0
        for col in range(-1, cols):
            x = col * bw + offset
            color = jitter(base if (row * 3 + col) % 5 else alt, 3, rng)
            bx0, by0 = max(inset, x), max(inset, y)
            bx1, by1 = min(size - 1 - inset, x + bw - 1), min(size - 1 - inset, y + bh - 1)
            if bx1 <= bx0 or by1 <= by0:
                continue
            d.rectangle((bx0, by0, bx1, by1), fill=rgba(color))
            if by0 == y and y >= inset:
                d.line((bx0, by0, bx1, by0), fill=rgba(light, 42))
            if bx0 == x and x >= inset:
                d.line((bx0, by0, bx0, by1), fill=rgba(light, 26))
            if by1 == y + bh - 1:
                d.line((bx0, by1, bx1, by1), fill=rgba(joint, 130))
            if bx1 == x + bw - 1:
                d.line((bx1, by0, bx1, by1), fill=rgba(joint, 100))


def _speckle(img: Image.Image, seed: int, color, count: int, alpha=(16, 42), size=(1, 2)) -> None:
    rng = rng_for(seed, 5)
    px = img.load()
    for _ in range(count):
        x, y = rng.randrange(1, TILE - 1), rng.randrange(1, TILE - 1)
        c = jitter(color, 12, rng)
        a = rng.randrange(alpha[0], alpha[1])
        r, g, b, _ = px[x, y]
        px[x, y] = (int(r * (1 - a / 255) + c[0] * a / 255), int(g * (1 - a / 255) + c[1] * a / 255),
                    int(b * (1 - a / 255) + c[2] * a / 255), 255)


def brick_tile(seed: int, *, base=None, alt=None, light=None, joint=None, bw=24, bh=24,
               moss=False, grass_edge=False) -> Image.Image:
    """青灰宫砖（主路）。`moss` 在砖缝里长苔；`grass_edge` 是贴着草地的路缘。"""
    img = Image.new("RGBA", (TILE, TILE))
    d = ImageDraw.Draw(img)
    rng = rng_for(seed, 3)
    _brick_grid(d, TILE, bw, bh, base or P["stone"], alt or P["stone_alt"], light or P["stone_light"],
                joint or P["joint"], rng)
    _speckle(img, seed, P["stone_dark"], 12)
    # 细裂纹（偶发）
    if rng.random() < 0.22:
        x, y = rng.randrange(4, 30), rng.randrange(4, 40)
        pts = [(x, y)]
        for _ in range(rng.randrange(3, 6)):
            pts.append((pts[-1][0] + rng.randrange(-6, 7), pts[-1][1] + rng.randrange(2, 7)))
        d.line(pts, fill=rgba(P["joint"], 110), width=1)
    if moss:
        for _ in range(rng.randrange(3, 7)):
            x, y = rng.randrange(0, TILE), rng.randrange(0, TILE)
            d.ellipse((x, y, x + rng.randrange(4, 10), y + rng.randrange(2, 5)), fill=rgba(P["moss"], rng.randrange(70, 140)))
    if grass_edge:
        for _ in range(9):
            x = rng.randrange(0, TILE)
            d.line((x, 0, x + rng.randrange(-2, 3), 3), fill=rgba(P["grass"], rng.randrange(140, 220)))
        d.line((0, 0, TILE, 0), fill=rgba(P["grass_dark"], 180))
    return img


def old_brick_tile(seed: int) -> Image.Image:
    """旧暖灰砖院落：小砖（16×24），磨损、苔、缺口。"""
    img = Image.new("RGBA", (TILE, TILE))
    d = ImageDraw.Draw(img)
    rng = rng_for(seed, 7)
    _brick_grid(d, TILE, 16, 24, P["old"], P["old_alt"], P["old_light"], (78, 70, 58, 255), rng, inset=0)
    _speckle(img, seed + 3, (86, 78, 64), 16)
    # 缺角
    for _ in range(rng.randrange(1, 4)):
        x, y = rng.randrange(2, TILE - 8), rng.randrange(2, TILE - 6)
        d.rectangle((x, y, x + rng.randrange(2, 6), y + rng.randrange(2, 5)), fill=rgba((92, 84, 72), rng.randrange(120, 200)))
    if rng.random() < 0.4:
        for _ in range(rng.randrange(2, 5)):
            x, y = rng.randrange(0, TILE), rng.randrange(0, TILE)
            d.ellipse((x, y, x + rng.randrange(4, 9), y + rng.randrange(2, 4)), fill=rgba(P["moss"], rng.randrange(80, 150)))
    return img


def grass_tile(seed: int) -> Image.Image:
    img = Image.new("RGBA", (TILE, TILE), rgba(P["soil"]))
    d = ImageDraw.Draw(img)
    rng = rng_for(seed, 11)
    # 土面明暗块
    for _ in range(6):
        x, y = rng.randrange(0, TILE), rng.randrange(0, TILE)
        d.ellipse((x - 8, y - 5, x + 8, y + 5), fill=rgba(jitter(P["soil"], 8, rng), 120))
    for _ in range(70):
        x, y = rng.randrange(0, TILE), rng.randrange(2, TILE)
        c = P["grass"] if rng.random() < 0.62 else P["grass_dark"]
        d.line((x, y, x + rng.randrange(-2, 3), y - rng.randrange(2, 7)), fill=rgba(c, rng.randrange(130, 230)))
    for _ in range(34):
        x, y = rng.randrange(0, TILE), rng.randrange(3, TILE)
        d.line((x, y, x + rng.randrange(-2, 3), y - rng.randrange(2, 5)), fill=rgba(P["grass_light"], rng.randrange(100, 190)))
    for _ in range(rng.randrange(1, 4)):
        x, y = rng.randrange(3, TILE - 3), rng.randrange(4, TILE - 3)
        color = P["blossom_white"] if rng.random() < 0.5 else (228, 206, 122)
        d.point((x, y), fill=rgba(color))
        d.point((x + 1, y), fill=rgba(color, 200))
        d.point((x, y - 1), fill=rgba(color, 150))
    return img


def flower_path_tile(seed: int) -> Image.Image:
    """花径砖：暖灰碎石 + 落瓣。"""
    img = Image.new("RGBA", (TILE, TILE), rgba(P["path"]))
    d = ImageDraw.Draw(img)
    rng = rng_for(seed, 17)
    # 先铺一层细砖缝
    _brick_grid(d, TILE, 16, 16, P["path"], P["path_alt"], P["path_light"], (82, 74, 64, 255), rng, inset=0, stagger=True)
    # 碎石
    for _ in range(12):
        cx, cy = rng.randrange(2, TILE - 2), rng.randrange(2, TILE - 2)
        rx, ry = rng.randrange(4, 9), rng.randrange(3, 6)
        col = jitter(P["path_alt"] if rng.random() < 0.5 else P["old"], 10, rng)
        d.ellipse((cx - rx, cy - ry, cx + rx, cy + ry), fill=rgba(col))
        d.arc((cx - rx, cy - ry, cx + rx, cy + ry), 195, 320, fill=rgba(P["path_light"], 80))
    # 落瓣
    for _ in range(rng.randrange(5, 10)):
        x, y = rng.randrange(0, TILE - 2), rng.randrange(0, TILE - 2)
        color = rng.choice([P["blossom"], P["blossom_light"], P["peony_light"], P["blossom_white"]])
        d.ellipse((x, y, x + rng.randrange(2, 5), y + rng.randrange(1, 3)), fill=rgba(color, rng.randrange(150, 230)))
    return img


def terrace_tile(seed: int) -> Image.Image:
    """殿前露台：大块石板 + 浅刻回纹。"""
    img = Image.new("RGBA", (TILE, TILE))
    d = ImageDraw.Draw(img)
    rng = rng_for(seed, 23)
    for row in range(2):
        y = row * 24
        color = jitter(P["terrace"] if row == 0 else P["terrace_alt"], 3, rng)
        d.rectangle((0, y, TILE - 1, y + 23), fill=rgba(color))
        d.line((0, y, TILE - 1, y), fill=rgba(P["terrace_light"], 96))
        d.line((0, y + 23, TILE - 1, y + 23), fill=rgba(P["joint"], 150), width=1)
        d.line((0, y + 1, TILE - 1, y + 1), fill=rgba(P["terrace_light"], 48))
    # 竖向接缝（两列错缝）
    sx = 24 if rng.random() < 0.5 else 0
    d.line((sx, 0, sx, 23), fill=rgba(P["joint"], 130))
    sy = 24 + (0 if sx == 24 else 24)
    if sy < TILE:
        d.line((0 if sx == 24 else 24, sy, 24 if sx == 24 else TILE - 1, sy), fill=rgba(P["joint"], 130))
    # 浅刻回纹（只在部分格子）
    if rng.random() < 0.55:
        ox, oy = rng.randrange(4, 16), rng.randrange(4, 12)
        col = rgba(P["terrace_light"], 60)
        for i in range(3):
            d.line((ox + i * 9, oy, ox + i * 9 + 6, oy), fill=col)
            d.line((ox + i * 9 + 6, oy, ox + i * 9 + 6, oy + 6), fill=col)
            d.line((ox + i * 9 + 6, oy + 6, ox + i * 9 + 2, oy + 6), fill=col)
    _speckle(img, seed, P["stone_dark"], 8)
    return img


def corridor_tile(seed: int) -> Image.Image:
    """廊下长条石板。"""
    img = Image.new("RGBA", (TILE, TILE))
    d = ImageDraw.Draw(img)
    rng = rng_for(seed, 29)
    for col in range(2):
        x = col * 24
        color = jitter(P["corridor"], 4, rng)
        d.rectangle((x, 0, x + 23, TILE - 1), fill=rgba(color))
        d.line((x, 0, x, TILE - 1), fill=rgba(P["corridor_light"], 46))
        d.line((x + 23, 0, x + 23, TILE - 1), fill=rgba(P["joint"], 110))
        for y in range(rng.randrange(5, 13), TILE, 17):
            d.line((x + 1, y, x + 22, y), fill=rgba(P["joint"], 86))
    _speckle(img, seed, P["stone_dark"], 10)
    return img


def threshold_tile(seed: int) -> Image.Image:
    """门槛 / 门洞格：白石门槛石 + 两侧门枕石，不画门扇（C4 画）。"""
    img = Image.new("RGBA", (TILE, TILE), rgba(P["terrace_alt"]))
    d = ImageDraw.Draw(img)
    rng = rng_for(seed, 37)
    # 门槛石
    d.rectangle((0, 14, TILE - 1, 36), fill=rgba(P["white_stone"]))
    d.line((0, 15, TILE - 1, 15), fill=rgba(P["white_stone_light"], 170))
    d.line((0, 35, TILE - 1, 35), fill=rgba(P["joint"], 150))
    for gx in range(6, TILE, 12):
        d.line((gx + rng.randrange(-1, 2), 16, gx + rng.randrange(-1, 2), 34), fill=rgba(P["plinth"], 110))
    # 门枕石（左右）
    for x in (0, TILE - 7):
        d.rectangle((x, 10, x + 6, 40), fill=rgba(P["white_stone"]))
        d.rectangle((x + 1, 10, x + 5, 40), fill=rgba(P["white_stone_light"]))
        d.line((x, 40, x + 6, 40), fill=rgba(P["joint"], 160))
    _speckle(img, seed, P["stone_dark"], 8)
    return img


# ------------------------------------------------------------------ 水面
def water_distance_field(water: set[tuple[int, int]]) -> dict[tuple[int, int], int]:
    dist: dict[tuple[int, int], int] = {}
    q: deque = deque()
    for cell in water:
        c, r = cell
        if any((c + dc, r + dr) not in water for dc, dr in ((1, 0), (-1, 0), (0, 1), (0, -1))):
            dist[cell] = 0
            q.append(cell)
    while q:
        c, r = q.popleft()
        nd = dist[(c, r)] + 1
        for dc, dr in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            n = (c + dc, r + dr)
            if n in water and n not in dist:
                dist[n] = nd
                q.append(n)
    return dist


def draw_water_region(canvas: Image.Image, water: set[tuple[int, int]], tile: int, *, origin=(0, 0),
                      seed: int = 7) -> Image.Image:
    """整片水面：按离岸距离深浅、波纹、荷叶、落瓣。"""
    if not water:
        return canvas
    ox, oy = origin
    dist = water_distance_field(water)
    maxd = max(dist.values()) if dist else 1
    # 底色：按离岸距离的连续渐变。先把逐格底色画在单独一层并做高斯模糊，再按水格轮廓裁回——
    # 这样小池（4 行深）也不会出现「中间一块深色矩形」的硬边梯田。靠岸的暗边改到后面单画。
    base = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    bd = ImageDraw.Draw(base)
    for (c, r) in water:
        k = min(1.0, (dist[(c, r)] + 0.35) / (max(1, maxd) + 0.7))
        col = [int(P["water_shallow"][i] + (P["water_deep"][i] - P["water_shallow"][i]) * k) for i in range(3)]
        x, y = ox + c * tile, oy + r * tile
        bd.rectangle((x - 2, y - 2, x + tile + 1, y + tile + 1), fill=rgba(tuple(col)))
    base = base.filter(ImageFilter.GaussianBlur(max(10, tile * 0.5)))
    shape = Image.new("L", canvas.size, 0)
    sd = ImageDraw.Draw(shape)
    for (c, r) in water:
        x, y = ox + c * tile, oy + r * tile
        sd.rectangle((x, y, x + tile - 1, y + tile - 1), fill=255)
    base.putalpha(Image.composite(base.getchannel("A"), Image.new("L", canvas.size, 0), shape))
    layer = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    layer.alpha_composite(base)
    d = ImageDraw.Draw(layer)
    # 靠岸 1 格：贴边的暗影线（只压边 10px，不做整格色块）
    for (c, r) in water:
        if dist[(c, r)] > 0:
            continue
        x, y = ox + c * tile, oy + r * tile
        for dc, dr in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            n = (c + dc, r + dr)
            if n in water:
                continue
            if dc == 1:
                d.rectangle((x + tile - 12, y, x + tile - 1, y + tile - 1), fill=rgba((16, 34, 38), 60))
            elif dc == -1:
                d.rectangle((x, y, x + 11, y + tile - 1), fill=rgba((16, 34, 38), 60))
            elif dr == 1:
                d.rectangle((x, y + tile - 12, x + tile - 1, y + tile - 1), fill=rgba((16, 34, 38), 60))
            else:
                d.rectangle((x, y, x + tile - 1, y + 11), fill=rgba((16, 34, 38), 60))

    # 波纹（整片水统一、按水格 alpha 遮罩）
    rng = rng_for(seed, len(water), 41)
    min_c = min(c for c, _ in water)
    max_c = max(c for c, _ in water)
    min_r = min(r for _, r in water)
    max_r = max(r for _, r in water)
    ripple = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    rd = ImageDraw.Draw(ripple)
    # 波纹：较亮的长弧 + 细碎短弧，像日光下的浅池
    for i in range((max_r - min_r) * 4):
        y = oy + (min_r + i * 0.25) * tile + rng.uniform(-6, 6)
        amp = rng.uniform(0.6, 2.4)
        phase = rng.uniform(0, math.tau)
        pts = []
        for x in range(ox + min_c * tile, ox + (max_c + 1) * tile + 1, 8):
            pts.append((x, y + math.sin((x - ox) / 42 + phase) * amp))
        if len(pts) > 1:
            rd.line(pts, fill=rgba(P["water_light"], rng.randrange(22, 66)), width=1)
    for _ in range(len(water) * 2):
        c = rng.choice(sorted(water))
        x0 = ox + c[0] * tile + rng.randrange(4, tile - 22)
        y0 = oy + c[1] * tile + rng.randrange(4, tile - 6)
        ln = rng.randrange(10, 22)
        rd.arc((x0, y0, x0 + ln, y0 + 6), 200, 340, fill=rgba(P["foam"], rng.randrange(30, 80)))
    for _ in range(len(water)):
        c = rng.choice(sorted(water))
        x0 = ox + c[0] * tile + rng.randrange(4, tile - 6)
        y0 = oy + c[1] * tile + rng.randrange(4, tile - 6)
        rd.point((x0, y0), fill=rgba((236, 244, 232), rng.randrange(120, 200)))
        rd.point((x0 + 1, y0), fill=rgba((236, 244, 232), rng.randrange(80, 160)))
    mask = Image.new("L", canvas.size, 0)
    md = ImageDraw.Draw(mask)
    for (c, r) in water:
        x, y = ox + c * tile, oy + r * tile
        md.rectangle((x, y, x + tile - 1, y + tile - 1), fill=255)
    ripple.putalpha(Image.composite(ripple.getchannel("A"), Image.new("L", canvas.size, 0), mask))
    layer.alpha_composite(ripple)

    # 荷叶 + 荷花 + 落瓣
    leaf_rng = rng_for(seed, len(water), 43)
    cells = sorted(water)
    for _ in range(max(4, len(water) // 7)):
        c = leaf_rng.choice(cells)
        x = ox + c[0] * tile + leaf_rng.randrange(8, tile - 8)
        y = oy + c[1] * tile + leaf_rng.randrange(8, tile - 8)
        rr = leaf_rng.randrange(6, 12)
        d.ellipse((x - rr, y - rr * 0.72, x + rr, y + rr * 0.72), fill=rgba(P["leaf_dark"], 215))
        d.ellipse((x - rr + 2, y - rr * 0.72 + 2, x + rr - 1, y + rr * 0.72 - 1), fill=rgba(P["leaf"], 225))
        d.line((x, y, x + rr * 0.7, y - rr * 0.2), fill=rgba(P["water_deep"], 120))
        if leaf_rng.random() < 0.4:
            d.ellipse((x - 2, y - rr * 0.72 - 4, x + 2, y - rr * 0.72), fill=rgba(P["peony_white"], 225))
    for _ in range(max(10, len(water) // 2)):
        c = leaf_rng.choice(cells)
        x = ox + c[0] * tile + leaf_rng.randrange(2, tile - 2)
        y = oy + c[1] * tile + leaf_rng.randrange(2, tile - 2)
        color = leaf_rng.choice([P["blossom"], P["blossom_light"], P["peony_light"]])
        d.ellipse((x, y, x + leaf_rng.randrange(2, 4), y + leaf_rng.randrange(1, 3)), fill=rgba(color, leaf_rng.randrange(120, 215)))

    canvas.alpha_composite(layer)
    return canvas


def draw_bank_edges(canvas: Image.Image, water: set[tuple[int, int]], tile: int, *, origin=(0, 0),
                    seed: int = 7) -> Image.Image:
    """池岸：水侧深线 + 泡沫线；陆侧白石压边 + 岸石。"""
    ox, oy = origin
    layer = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    rng = rng_for(seed, 47)
    for (c, r) in water:
        x, y = ox + c * tile, oy + r * tile
        for dc, dr in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            n = (c + dc, r + dr)
            if n in water:
                continue
            lx, ly = ox + n[0] * tile, oy + n[1] * tile
            if dc == 1:
                d.line((x + tile - 1, y, x + tile - 1, y + tile - 1), fill=rgba(P["water_deep"], 160), width=2)
                d.line((x + tile - 3, y, x + tile - 3, y + tile - 1), fill=rgba(P["foam"], 120), width=1)
                d.rectangle((lx, ly, lx + 4, ly + tile - 1), fill=rgba(P["white_stone"], 225))
                d.line((lx + 1, ly, lx + 1, ly + tile - 1), fill=rgba(P["white_stone_light"], 160))
                d.line((lx, ly, lx, ly + tile - 1), fill=rgba(P["joint"], 150))
            elif dc == -1:
                d.line((x, y, x, y + tile - 1), fill=rgba(P["water_deep"], 160), width=2)
                d.line((x + 2, y, x + 2, y + tile - 1), fill=rgba(P["foam"], 120), width=1)
                d.rectangle((lx + tile - 5, ly, lx + tile - 1, ly + tile - 1), fill=rgba(P["white_stone"], 225))
                d.line((lx + tile - 2, ly, lx + tile - 2, ly + tile - 1), fill=rgba(P["white_stone_light"], 160))
            elif dr == 1:
                d.line((x, y + tile - 1, x + tile - 1, y + tile - 1), fill=rgba(P["water_deep"], 160), width=2)
                d.line((x, y + tile - 3, x + tile - 1, y + tile - 3), fill=rgba(P["foam"], 120), width=1)
                d.rectangle((lx, ly, lx + tile - 1, ly + 4), fill=rgba(P["white_stone"], 225))
                d.line((lx, ly + 1, lx + tile - 1, ly + 1), fill=rgba(P["white_stone_light"], 150))
            else:
                d.line((x, y, x + tile - 1, y), fill=rgba(P["water_deep"], 160), width=2)
                d.line((x, y + 2, x + tile - 1, y + 2), fill=rgba(P["foam"], 120), width=1)
                d.rectangle((lx, ly + tile - 5, lx + tile - 1, ly + tile - 1), fill=rgba(P["white_stone"], 225))
            if rng.random() < 0.3:
                bx, by = x + rng.randrange(4, tile - 4), y + rng.randrange(4, tile - 4)
                rr = rng.randrange(2, 5)
                d.ellipse((bx - rr, by - rr, bx + rr, by + rr), fill=rgba(P["rock"], 205))
                d.arc((bx - rr, by - rr, bx + rr, by + rr), 200, 330, fill=rgba(P["rock_light"], 130))
    canvas.alpha_composite(layer)
    return canvas


def draw_bridge_stubs(canvas: Image.Image, cells: set[tuple[int, int]], tile: int, *,
                      origin=(0, 0), water: set[tuple[int, int]] | None = None,
                      walls: set[tuple[int, int]] | None = None, seed: int = 7) -> Image.Image:
    """断桥残桩：只在桥格靠岸的一端画石桥台 + 伸进水里的一截断梁 + 铁环。

    桥面/栏杆/浮桥升起由 C4 画；这里保证「桥不在时」的画面读得出一座断桥的残端。
    """
    if not cells:
        return canvas
    water = water if water is not None else cells
    walls = walls or set()
    ox, oy = origin
    layer = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    rng = rng_for(seed, 53)
    for (c, r) in sorted(cells):
        x, y = ox + c * tile, oy + r * tile
        for dc, dr in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            n = (c + dc, r + dr)
            if n in water or n in walls:
                continue  # 只认「靠岸」那一侧
            # 石桥台：贴岸 14px
            if dc == 1:
                bx0 = x
                d.rectangle((bx0, y + 2, bx0 + 15, y + tile - 3), fill=rgba(P["white_stone"]))
                d.rectangle((bx0 + 1, y + 3, bx0 + 5, y + tile - 4), fill=rgba(P["white_stone_light"], 190))
                d.line((bx0 + 15, y + 2, bx0 + 15, y + tile - 3), fill=rgba(P["joint"], 190), width=2)
                # 断梁
                d.rectangle((bx0 + 16, y + 18, bx0 + 33, y + 28), fill=rgba(P["bark"]))
                d.line((bx0 + 16, y + 19, bx0 + 33, y + 19), fill=rgba(P["bark_light"], 190))
                for ex in (bx0 + 33, bx0 + 36):
                    d.point((ex, y + 21 + rng.randrange(0, 4)), fill=rgba(P["bark_dark"]))
                d.ellipse((bx0 + 30, y + 24, bx0 + 35, y + 29), fill=None, outline=rgba(P["plinth"], 220))
            elif dc == -1:
                bx0 = x + tile - 16
                d.rectangle((bx0, y + 2, x + tile - 1, y + tile - 3), fill=rgba(P["white_stone"]))
                d.rectangle((bx0 + 1, y + 3, bx0 + 5, y + tile - 4), fill=rgba(P["white_stone_light"], 190))
                d.line((bx0, y + 2, bx0, y + tile - 3), fill=rgba(P["joint"], 190), width=2)
                d.rectangle((bx0 - 18, y + 18, bx0 - 2, y + 28), fill=rgba(P["bark"]))
                d.line((bx0 - 18, y + 19, bx0 - 2, y + 19), fill=rgba(P["bark_light"], 190))
                d.ellipse((bx0 - 23, y + 24, bx0 - 18, y + 29), fill=None, outline=rgba(P["plinth"], 220))
            elif dr == 1:
                d.rectangle((x + 2, y, x + tile - 3, y + 15), fill=rgba(P["white_stone"]))
                d.line((x + 2, y, x + tile - 3, y + 1), fill=rgba(P["white_stone_light"], 190))
                d.line((x + 2, y + 15, x + tile - 3, y + 15), fill=rgba(P["joint"], 190), width=2)
                d.rectangle((x + 18, y + 16, x + 28, y + 33), fill=rgba(P["bark"]))
                d.line((x + 19, y + 16, x + 19, y + 33), fill=rgba(P["bark_light"], 190))
            else:
                d.rectangle((x + 2, y + tile - 16, x + tile - 3, y + tile - 1), fill=rgba(P["white_stone"]))
                d.line((x + 2, y + tile - 16, x + tile - 3, y + tile - 16), fill=rgba(P["joint"], 190), width=2)
                d.rectangle((x + 18, y + tile - 34, x + 28, y + tile - 17), fill=rgba(P["bark"]))
                d.line((x + 19, y + tile - 34, x + 19, y + tile - 17), fill=rgba(P["bark_light"], 190))
            # 断口处的白沫
            d.arc((x + 12, y + 16, x + 38, y + 32), 200, 340, fill=rgba(P["foam"], 130))
    canvas.alpha_composite(layer)
    return canvas


# ------------------------------------------------------------------ 墙 / 门
def draw_walls(canvas: Image.Image, walls: set[tuple[int, int]], tile: int, *, origin=(0, 0),
               doors: set[tuple[int, int]] | None = None, deep: set[tuple[int, int]] | None = None,
               seed: int = 13) -> Image.Image:
    """朱墙 + 金琉璃檐。南/西/东邻开口的一侧画窄立面，其余画瓦顶。门洞格跳过。

    `deep` 是离任何开口 >2 格的「厚墙体内部」：那里不画金瓦，画深青瓦海（避免整片宫墙
    变成一张金色地毯，也让院落轮廓在俯视图里跳出来）。
    """
    if not walls:
        return canvas
    ox, oy = origin
    doors = doors or set()
    deep = deep or set()
    layer = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    rng = rng_for(seed, 43)

    def wall_at(c: int, r: int) -> bool:
        return (c, r) in walls and (c, r) not in doors

    for (c, r) in sorted(walls):
        if (c, r) in doors:
            continue
        x, y = ox + c * tile, oy + r * tile
        south_open = not wall_at(c, r + 1)
        west_open = not wall_at(c - 1, r)
        east_open = not wall_at(c + 1, r)
        north_open = not wall_at(c, r - 1)

        if (c, r) in deep:
            # 厚墙内部：深青瓦海（俯视屋面），安静、低对比，作为院落的暗底
            base = jitter((30, 38, 44), 3, rng)
            d.rectangle((x, y, x + tile - 1, y + tile - 1), fill=rgba(base))
            for col in range(4):
                cx = x + col * 12
                d.line((cx + 1, y, cx + 1, y + tile - 1), fill=rgba((18, 24, 30), 200), width=2)
                d.line((cx + 5, y, cx + 5, y + tile - 1), fill=rgba((54, 66, 72), 110), width=1)
            for cy in range(0, tile, 16):
                d.line((x, y + cy, x + tile - 1, y + cy), fill=rgba((16, 22, 28), 140))
            # 极淡的脊线：每 4 格一条中脊
            if (c % 4 == 0 and (c - 1, r) not in deep):
                d.line((x + 2, y, x + 2, y + tile - 1), fill=rgba((84, 74, 46), 90), width=2)
            for _ in range(2):
                px, py = x + rng.randrange(2, tile - 4), y + rng.randrange(2, tile - 4)
                d.ellipse((px, py, px + 4, py + 2), fill=rgba((20, 60, 48), rng.randrange(20, 50)))
            continue

        # ---- 瓦顶：竖向筒瓦垄（沿坡向）
        d.rectangle((x, y, x + tile - 1, y + tile - 1), fill=rgba(P["gold"]))
        for col in range(4):
            cx = x + col * 12
            shade = jitter(P["gold"], 4, rng)
            d.rectangle((cx, y, cx + 11, y + tile - 1), fill=rgba(shade))
            # 筒瓦高光在左侧、阴影在右侧
            d.line((cx + 1, y, cx + 1, y + tile - 1), fill=rgba(P["gold_dark"], 190), width=1)
            d.line((cx + 3, y, cx + 3, y + tile - 1), fill=rgba(P["gold_light"], 200), width=2)
            d.line((cx + 6, y, cx + 6, y + tile - 1), fill=rgba(P["gold_light"], 70), width=1)
            d.line((cx + 10, y, cx + 10, y + tile - 1), fill=rgba(P["gold_dark"], 190), width=1)
            # 瓦片横节（每 12px 一节）
            for cy in range(0, tile, 12):
                d.line((cx + 1, y + cy, cx + 10, y + cy), fill=rgba(P["gold_dark"], 90))
        # 正脊（南北走向的墙每 48 一格重复一条脊）
        if north_open:
            d.line((x, y + 2, x + tile - 1, y + 2), fill=rgba(P["gold_dark"], 200), width=2)
            d.line((x, y + 4, x + tile - 1, y + 4), fill=rgba(P["gold_light"], 110), width=1)
        # 斑驳
        for _ in range(3):
            px, py = x + rng.randrange(2, tile - 4), y + rng.randrange(2, tile - 4)
            d.ellipse((px, py, px + rng.randrange(3, 8), py + rng.randrange(2, 5)), fill=rgba(P["gold_dark"], rng.randrange(28, 64)))

        # ---- 南立面：檐口瓦当 + 朱墙 + 石下碱
        if south_open:
            fy0 = y + tile - 24
            # 瓦当一排（檐口圆盘）
            d.rectangle((x, fy0, x + tile - 1, fy0 + 7), fill=rgba(P["gold_dark"]))
            for cx in range(0, tile, 12):
                d.ellipse((x + cx + 1, fy0, x + cx + 11, fy0 + 8), fill=rgba(P["gold"]))
                d.ellipse((x + cx + 2, fy0 + 1, x + cx + 8, fy0 + 6), fill=rgba(P["gold_light"]))
                d.point((x + cx + 5, fy0 + 3), fill=rgba(P["gold_dark"]))
            # 朱墙
            d.rectangle((x, fy0 + 8, x + tile - 1, y + tile - 9), fill=rgba(P["wall"]))
            d.line((x, fy0 + 8, x + tile - 1, fy0 + 8), fill=rgba(P["roof_shadow"], 220), width=2)
            d.line((x, fy0 + 10, x + tile - 1, fy0 + 10), fill=rgba(P["wall_light"], 80), width=1)
            # 竖向分缝 / 抹灰斑
            for _ in range(4):
                px = x + rng.randrange(2, tile - 2)
                d.line((px, fy0 + 11, px, y + tile - 10), fill=rgba(P["wall_dark"], rng.randrange(40, 90)))
            for _ in range(4):
                px, py = x + rng.randrange(1, tile - 4), fy0 + rng.randrange(11, 18)
                d.ellipse((px, py, px + rng.randrange(3, 8), py + 2), fill=rgba(P["wall_dark"], rng.randrange(30, 70)))
            # 石下碱
            d.rectangle((x, y + tile - 9, x + tile - 1, y + tile - 1), fill=rgba(P["plinth"]))
            d.line((x, y + tile - 9, x + tile - 1, y + tile - 9), fill=rgba(P["plinth_light"], 130))
            for gx in range(x + 6, x + tile, 12):
                d.line((gx, y + tile - 9, gx, y + tile - 1), fill=rgba(P["joint"], 100))
            # 漏窗（偶发）
            if rng.random() < 0.05:
                wx = x + rng.randrange(8, 26)
                wy = fy0 + 12
                d.rectangle((wx, wy, wx + 14, wy + 8), fill=rgba((70, 50, 34), 225))
                for i in range(3):
                    d.line((wx + 2 + i * 4, wy + 1, wx + 2 + i * 4, wy + 7), fill=rgba(P["gold_light"], 130))
                d.line((wx, wy + 4, wx + 14, wy + 4), fill=rgba(P["gold_light"], 110))
            # 墙脚接地阴影（投到南侧地面上）
            for i in range(1, 9):
                d.line((x, y + tile - 1 + i, x + tile - 1, y + tile - 1 + i), fill=rgba((10, 16, 16), int(84 * (1 - i / 9) ** 1.6)))
        # ---- 西/东立面（窄条）
        if west_open:
            d.rectangle((x, y, x + 9, y + tile - 1), fill=rgba(P["gold_dark"]))
            for cy in range(0, tile, 12):
                d.ellipse((x + 1, y + cy, x + 9, y + cy + 9), fill=rgba(P["gold"]))
                d.ellipse((x + 2, y + cy + 1, x + 6, y + cy + 6), fill=rgba(P["gold_light"]))
            d.rectangle((x, y + 8, x + 5, y + tile - 10), fill=rgba(P["wall_dark"]))
            d.rectangle((x, y + tile - 9, x + 9, y + tile - 1), fill=rgba(P["plinth"]))
        if east_open:
            d.rectangle((x + tile - 10, y, x + tile - 1, y + tile - 1), fill=rgba(P["gold_dark"]))
            for cy in range(0, tile, 12):
                d.ellipse((x + tile - 10, y + cy, x + tile - 2, y + cy + 9), fill=rgba(P["gold"]))
                d.ellipse((x + tile - 8, y + cy + 1, x + tile - 4, y + cy + 6), fill=rgba(P["gold_light"]))
            d.rectangle((x + tile - 6, y + 8, x + tile - 1, y + tile - 10), fill=rgba(P["wall_dark"]))
            d.rectangle((x + tile - 10, y + tile - 9, x + tile - 1, y + tile - 1), fill=rgba(P["plinth"]))
    canvas.alpha_composite(layer)
    return canvas


# ------------------------------------------------------------------ 阴影 / 光
def draw_contact_shadow(canvas: Image.Image, x: float, y: float, rx: float, ry: float, *, alpha=96) -> None:
    pad = int(max(rx, ry) * 0.9) + 4
    w = int(rx * 2 + pad * 2)
    h = int(ry * 2 + pad * 2)
    small = Image.new("L", (max(1, w), max(1, h)), 0)
    ImageDraw.Draw(small).ellipse((pad, pad, pad + rx * 2, pad + ry * 2), fill=alpha)
    small = small.filter(ImageFilter.GaussianBlur(max(1, int(min(rx, ry) * 0.4))))
    patch = Image.new("RGBA", small.size, (18, 26, 24, 255))
    patch.putalpha(small)
    canvas.alpha_composite(patch, (int(x - rx - pad), int(y - ry - pad)))


def draw_light_wash(canvas: Image.Image, *, alpha: int = 16) -> Image.Image:
    w, h = canvas.size
    small = Image.new("RGB", (8, 8))
    for y in range(8):
        for x in range(8):
            t = (x * 0.6 + y * 0.4) / 7
            small.putpixel((x, y), (int(255 * (1 - t) + 60 * t), int(236 * (1 - t) + 96 * t), int(190 * (1 - t) + 112 * t)))
    overlay = small.resize((w, h), Image.BILINEAR).convert("RGBA")
    overlay.putalpha(alpha)
    canvas.alpha_composite(overlay)
    return canvas


# ------------------------------------------------------------------ 花木
def draw_tree(canvas: Image.Image, x: float, y: float, state: str, *, seed: int = 101, scale: float = 1.0) -> None:
    """海棠：`bloom` 盛花 / `bare` 枯枝。`x,y` 为树根（脚底中心），树干与枝几何两态一致。"""
    rng = rng_for(seed, 53)
    trunk_h = 128 * scale
    layer = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    bx, by = x, y
    d.ellipse((bx - 42 * scale, by - 11 * scale, bx + 42 * scale, by + 9 * scale), fill=(20, 28, 24, 96))
    # 树干
    for i in range(int(trunk_h)):
        t = i / trunk_h
        cx = bx + math.sin(t * 2.4) * 6 * scale
        cy = by - i
        half = (9 - 4.5 * t) * scale
        d.line((cx - half, cy, cx + half, cy), fill=rgba(P["bark"] if i % 6 else P["bark_light"]))
        if i % 3 == 0:
            d.line((cx - half * 0.6, cy, cx - half * 0.2, cy), fill=rgba(P["bark_dark"], 170))
    # 根部
    for dx in (-10, 10):
        d.line((bx, by, bx + dx * scale, by + 5 * scale), fill=rgba(P["bark_dark"]), width=max(2, int(3 * scale)))

    tips: list[tuple[float, float]] = []

    def branch(px, py, dx, dy, width, depth):
        ex, ey = px + dx * scale, py + dy * scale
        mx = (px + ex) / 2 + rng.uniform(-6, 6) * scale
        my = (py + ey) / 2 + rng.uniform(-6, 6) * scale
        d.line((px, py, mx, my, ex, ey), fill=rgba(P["bark"] if depth < 2 else P["bark_dark"]), width=max(1, int(width * scale)))
        if depth < 3:
            for _ in range(2):
                branch(ex, ey, rng.uniform(-32, 32), rng.uniform(-36, -6), max(1, width - 1), depth + 1)
        else:
            tips.append((ex, ey))

    top_y = by - trunk_h
    mains = [
        ((bx + 2, by - trunk_h * 0.58), (-62, -48), 6),
        ((bx + 4, by - trunk_h * 0.74), (58, -44), 6),
        ((bx + 6, by - trunk_h * 0.88), (-28, -56), 5),
        ((bx + 7, by - trunk_h * 0.94), (38, -58), 5),
        ((bx + 1, by - trunk_h * 0.46), (-88, -26), 5),
        ((bx + 3, by - trunk_h * 0.52), (88, -22), 5),
    ]
    for (px, py), (dx, dy), width in mains:
        branch(px, py, dx, dy, width, 0)

    if state == "bloom":
        clusters = list(tips)
        for _ in range(54):
            clusters.append((bx + rng.uniform(-118, 118) * scale, top_y + rng.uniform(-78, 58) * scale))
        # 先铺暗粉，再亮粉，最后白点
        for cx, cy in clusters:
            rr = rng.uniform(8, 16) * scale
            d.ellipse((cx - rr, cy - rr * 0.72, cx + rr, cy + rr * 0.72), fill=rgba(P["blossom_dark"], 200))
            d.ellipse((cx - rr * 0.72, cy - rr * 0.56, cx + rr * 0.72, cy + rr * 0.56), fill=rgba(P["blossom"], 225))
            d.ellipse((cx - rr * 0.42, cy - rr * 0.34, cx + rr * 0.42, cy + rr * 0.34), fill=rgba(P["blossom_light"], 235))
            d.point((cx, cy - 1), fill=rgba(P["blossom_white"], 245))
        # 树冠下沿的叶
        for _ in range(16):
            px, py = bx + rng.uniform(-96, 96) * scale, top_y + rng.uniform(14, 54) * scale
            d.ellipse((px - 5 * scale, py - 3 * scale, px + 5 * scale, py + 3 * scale), fill=rgba(P["leaf_dark"], 190))
        # 树下落花
        for _ in range(22):
            px, py = bx + rng.uniform(-72, 72) * scale, by + rng.uniform(-14, 16) * scale
            d.ellipse((px, py, px + 2.4, py + 1.4), fill=rgba(P["blossom"], 190))
    else:
        for cx, cy in tips:
            for _ in range(2):
                d.line((cx, cy, cx + rng.uniform(-14, 14) * scale, cy + rng.uniform(-14, 10) * scale),
                       fill=rgba(P["bark_dark"], 235), width=1)
        # 明显断枝：一处折口
        fx, fy = bx + 44 * scale, by - trunk_h * 0.68
        d.line((fx, fy, fx + 18 * scale, fy - 8 * scale), fill=rgba(P["bark"]), width=max(2, int(5 * scale)))
        d.line((fx + 18 * scale, fy - 8 * scale, fx + 28 * scale, fy - 3 * scale), fill=rgba(P["bark_light"]), width=max(1, int(2 * scale)))
        d.line((fx + 18 * scale, fy - 8 * scale, fx + 22 * scale, fy - 13 * scale), fill=rgba(P["bark_light"]), width=1)
    canvas.alpha_composite(layer)


def silk_patch(scale: float = 1.0, frame: int = 0, *, faded: bool = False) -> Image.Image:
    """一截打两个结的红绸（独立贴片，运行时摆动用）。约 22×22 中心锚。"""
    alpha = 170 if faded else 245
    sway = [0, 2, 0, -2][frame % 4] * scale
    w = max(8, int(36 * scale))
    img = Image.new("RGBA", (w, int(34 * scale)), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    cx, cy = w / 2, 8 * scale
    # 结一、结二
    for dx, col in ((-4 * scale, P["silk_dark"]), (-2 * scale, P["silk"]), (3 * scale, P["silk_light"]), (5 * scale, P["silk_dark"])):
        d.ellipse((cx + dx - 3 * scale, cy - 3 * scale, cx + dx + 3 * scale, cy + 3 * scale), fill=rgba(col, alpha))
    # 尾带
    d.line((cx - 4 * scale, cy + 2 * scale, cx - 6 * scale + sway, cy + 20 * scale), fill=rgba(P["silk"], alpha), width=max(2, int(3 * scale)))
    d.line((cx + 4 * scale, cy + 2 * scale, cx + 7 * scale + sway, cy + 17 * scale), fill=rgba(P["silk_dark"], alpha), width=max(2, int(3 * scale)))
    d.line((cx - 6 * scale + sway, cy + 20 * scale, cx - 7 * scale + sway, cy + 23 * scale), fill=rgba(P["silk_light"], alpha), width=max(1, int(2 * scale)))
    return img


def _paste(canvas: Image.Image, patch: Image.Image, x: float, y: float) -> None:
    canvas.alpha_composite(patch, (int(round(x)), int(round(y))))


def draw_peony_bush(canvas: Image.Image, x: float, y: float, *, seed: int = 77, size: float = 1.0,
                    palette: Sequence[Sequence[int]] | None = None) -> None:
    """牡丹丛（局部贴片，中心锚 `x,y`）。"""
    rng = rng_for(seed, 59)
    w, h = max(8, int(76 * size)), max(8, int(58 * size))
    patch = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(patch)
    cx, cy = w / 2, h * 0.62
    pale = palette or [P["peony"], P["peony_light"], P["peony_white"]]
    d.ellipse((cx - 26 * size, cy - 8 * size, cx + 26 * size, cy + 12 * size), fill=(18, 26, 22, 70))
    for _ in range(12):
        a = rng.uniform(0, math.tau)
        rx = rng.uniform(10, 24) * size
        lx, ly = cx + math.cos(a) * rx, cy + math.sin(a) * rx * 0.5
        d.ellipse((lx - 12 * size, ly - 7 * size, lx + 12 * size, ly + 7 * size), fill=rgba(P["leaf_dark"], 238))
        d.ellipse((lx - 9 * size, ly - 5 * size, lx + 9 * size, ly + 5 * size), fill=rgba(P["leaf"], 225))
        d.line((lx - 7 * size, ly, lx + 7 * size, ly - 2 * size), fill=rgba(P["leaf_light"], 160))
    for _ in range(3):
        fx = cx + rng.uniform(-13, 13) * size
        fy = cy - rng.uniform(4, 14) * size
        rr = rng.uniform(7, 11) * size
        for layer_i, (rad, color) in enumerate([(rr, P["peony_dark"]), (rr * 0.74, pale[0]), (rr * 0.5, pale[1]), (rr * 0.26, pale[2])]):
            for j in range(8 - layer_i):
                a = math.tau * j / (8 - layer_i) + 0.2
                px = fx + math.cos(a) * rad * 0.42
                py = fy + math.sin(a) * rad * 0.28
                d.ellipse((px - rad * 0.34, py - rad * 0.24, px + rad * 0.34, py + rad * 0.24), fill=rgba(color, 240))
    _paste(canvas, patch, x - cx, y - cy)


def draw_rockery(canvas: Image.Image, x: float, y: float, *, seed: int = 88, size: float = 1.0) -> None:
    rng = rng_for(seed, 61)
    w, h = max(16, int(168 * size)), max(16, int(154 * size))
    patch = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(patch)
    cx, cy = w / 2, h * 0.54
    d.ellipse((cx - 64 * size, cy + 8 * size, cx + 64 * size, cy + 40 * size), fill=(18, 26, 22, 76))
    blobs = [
        (-52, 6, 34, 26, P["rock"]),
        (-16, -22, 38, 32, P["rock_light"]),
        (24, 0, 32, 26, P["rock"]),
        (-2, 24, 42, 20, P["rock_dark"]),
        (-36, -26, 22, 18, P["rock"]),
        (30, -22, 20, 16, P["rock_light"]),
    ]
    for dx, dy, rx, ry, col in blobs:
        d.ellipse((cx + (dx - rx) * size, cy + (dy - ry) * size, cx + (dx + rx) * size, cy + (dy + ry) * size), fill=rgba(col))
    for _ in range(26):
        px = cx + rng.uniform(-62, 54) * size
        py = cy + rng.uniform(-42, 34) * size
        d.line((px, py, px + rng.uniform(-14, 14) * size, py + rng.uniform(-3, 12) * size), fill=rgba(P["rock_dark"], 175), width=1)
    for _ in range(10):
        px = cx + rng.uniform(-50, 44) * size
        py = cy + rng.uniform(-34, 26) * size
        d.ellipse((px, py, px + rng.uniform(8, 16) * size, py + rng.uniform(4, 8) * size), fill=rgba(P["moss"], 155))
    _paste(canvas, patch, x - cx, y - cy)


def draw_half_eave(canvas: Image.Image, x: float, y: float, *, seed: int = 99, size: float = 1.0,
                   flip: bool = False) -> None:
    """半截檐：嵌在地里的金色残檐，一端是断口（梦域碎片地标）。`x,y` 为底边中点。"""
    rng = rng_for(seed, 67)
    w, h = int(236 * size), int(112 * size)
    patch = Image.new("RGBA", (w + 24, h + 24), (0, 0, 0, 0))
    d = ImageDraw.Draw(patch)
    ox, oy = 12, 12
    d.ellipse((ox + 8, oy + h - 32, ox + w - 4, oy + h + 2), fill=(14, 20, 18, 84))
    d.polygon([(ox + 22, oy + 10), (ox + w - 26, oy + 10), (ox + w - 8, oy + h - 44), (ox + 4, oy + h - 44)], fill=rgba(P["gold"]))
    cols = 8
    for i in range(cols):
        t0 = (i + 0.5) / cols
        xt = ox + 22 + t0 * (w - 48)
        xb = ox + 4 + t0 * (w - 12)
        d.line((xt, oy + 10, xb, oy + h - 44), fill=rgba(P["gold_dark"], 150), width=2)
        d.line((xt + 3, oy + 10, xb + 3, oy + h - 44), fill=rgba(P["gold_light"], 170), width=2)
    d.rectangle((ox + 20, oy + 6, ox + w - 24, oy + 14), fill=rgba(P["gold_light"]))
    d.line((ox + 20, oy + 14, ox + w - 24, oy + 14), fill=rgba(P["gold_dark"], 180))
    d.rectangle((ox + 4, oy + h - 46, ox + w - 8, oy + h - 36), fill=rgba(P["gold_dark"]))
    step = (w - 12) / 12
    for i in range(12):
        cxp = ox + 4 + i * step
        d.ellipse((cxp + 1, oy + h - 48, cxp + step - 2, oy + h - 36), fill=rgba(P["gold"]))
        d.ellipse((cxp + 3, oy + h - 46, cxp + step - 5, oy + h - 39), fill=rgba(P["gold_light"]))
    d.polygon([(ox + 2, oy + h - 36), (ox + w - 6, oy + h - 36), (ox + w - 10, oy + h - 16), (ox + 6, oy + h - 16)], fill=rgba(P["wall"]))
    d.line((ox + 4, oy + h - 34, ox + w - 8, oy + h - 34), fill=rgba(P["roof_shadow"], 220), width=2)
    for i in range(6):
        bx = ox + 20 + i * ((w - 48) / 5)
        d.rectangle((bx - 3, oy + h - 26, bx + 3, oy + h - 16), fill=rgba(P["wall_dark"], 200))
    cut_x = ox + w - 26
    for i in range(5):
        cy = oy + 12 + i * ((h - 52) / 4)
        d.line((cut_x, cy, cut_x + rng.uniform(6, 16), cy + 3), fill=rgba(P["gold_dark"]), width=2)
        d.line((cut_x - 1, cy, cut_x - 1, cy + 6), fill=rgba(P["bark_light"]), width=2)
    if flip:
        patch = patch.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    _paste(canvas, patch, x - patch.width / 2, y - patch.height)


def draw_lantern(canvas: Image.Image, x: float, y: float, *, seed: int = 111) -> None:
    patch = Image.new("RGBA", (64, 100), (0, 0, 0, 0))
    d = ImageDraw.Draw(patch)
    cx, cy = 32, 92
    d.ellipse((cx - 22, cy - 8, cx + 22, cy + 8), fill=(20, 26, 22, 76))
    d.rectangle((cx - 12, cy - 44, cx + 12, cy - 6), fill=rgba(P["plinth"]))
    d.line((cx - 12, cy - 44, cx - 12, cy - 6), fill=rgba(P["plinth_light"], 130))
    d.rectangle((cx - 18, cy - 66, cx + 18, cy - 44), fill=rgba(P["white_stone"]))
    d.rectangle((cx - 10, cy - 60, cx + 10, cy - 49), fill=rgba(P["lantern"], 235))
    d.rectangle((cx - 2, cy - 60, cx + 2, cy - 49), fill=rgba((150, 104, 52), 160))
    d.polygon([(cx - 26, cy - 66), (cx + 26, cy - 66), (cx + 14, cy - 80), (cx - 14, cy - 80)], fill=rgba(P["plinth"]))
    d.line((cx - 18, cy - 66, cx + 18, cy - 66), fill=rgba(P["white_stone_light"], 170))
    _paste(canvas, patch, x - cx, y - cy)


def draw_stele(canvas: Image.Image, x: float, y: float, *, seed: int = 121) -> None:
    patch = Image.new("RGBA", (64, 110), (0, 0, 0, 0))
    d = ImageDraw.Draw(patch)
    cx, cy = 32, 100
    d.ellipse((cx - 28, cy - 8, cx + 28, cy + 8), fill=(20, 26, 22, 76))
    d.rectangle((cx - 6, cy - 12, cx + 6, cy - 2), fill=rgba(P["plinth"]))
    d.rectangle((cx - 18, cy - 72, cx + 18, cy - 10), fill=rgba(P["white_stone"]))
    d.polygon([(cx - 18, cy - 72), (cx - 4, cy - 80), (cx + 10, cy - 74), (cx + 18, cy - 66), (cx + 18, cy - 60), (cx - 18, cy - 62)], fill=rgba(P["white_stone_light"]))
    for i in range(4):
        d.line((cx - 12, cy - 54 + i * 10, cx + 12, cy - 54 + i * 10), fill=rgba(P["plinth"], 170), width=1)
    d.line((cx - 18, cy - 10, cx + 18, cy - 10), fill=rgba(P["plinth"], 210), width=3)
    _paste(canvas, patch, x - cx, y - cy)


def draw_reed(canvas: Image.Image, x: float, y: float, *, seed: int = 131, count: int = 7) -> None:
    rng = rng_for(seed, 71)
    patch = Image.new("RGBA", (76, 76), (0, 0, 0, 0))
    d = ImageDraw.Draw(patch)
    cx, cy = 38, 62
    for _ in range(count):
        bx = cx + rng.uniform(-18, 18)
        by = cy + rng.uniform(-4, 4)
        h = rng.uniform(22, 46)
        bend = rng.uniform(-8, 8)
        d.line((bx, by, bx + bend, by - h), fill=rgba(P["grass_dark"]), width=1)
        d.line((bx + bend, by - h, bx + bend + rng.uniform(-4, 4), by - h - 6), fill=rgba((154, 134, 96), 200), width=2)
    _paste(canvas, patch, x - cx, y - cy)


def draw_potted_plant(canvas: Image.Image, x: float, y: float, *, seed: int = 141) -> None:
    rng = rng_for(seed, 73)
    patch = Image.new("RGBA", (56, 72), (0, 0, 0, 0))
    d = ImageDraw.Draw(patch)
    cx, cy = 28, 62
    d.ellipse((cx - 16, cy - 4, cx + 16, cy + 6), fill=(20, 26, 22, 76))
    d.polygon([(cx - 11, cy - 20), (cx + 11, cy - 20), (cx + 8, cy), (cx - 8, cy)], fill=rgba((86, 112, 128)))
    d.rectangle((cx - 13, cy - 24, cx + 13, cy - 19), fill=rgba((110, 138, 152)))
    d.line((cx - 9, cy - 14, cx + 9, cy - 14), fill=rgba((204, 212, 210), 180))
    d.line((cx - 8, cy - 9, cx - 4, cy - 12), fill=rgba((204, 212, 210), 140))
    for _ in range(8):
        a = rng.uniform(-2.6, -0.5)
        ln = rng.uniform(12, 22)
        d.line((cx, cy - 24, cx + math.cos(a) * ln, cy - 24 + math.sin(a) * ln), fill=rgba(P["leaf"], 230), width=2)
        d.ellipse((cx + math.cos(a) * ln - 4, cy - 24 + math.sin(a) * ln - 3, cx + math.cos(a) * ln + 4, cy - 24 + math.sin(a) * ln + 3), fill=rgba(P["leaf_light"], 225))
    _paste(canvas, patch, x - cx, y - cy)
