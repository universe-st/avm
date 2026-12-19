#!/usr/bin/env python3
"""慈宁宫宫苑的程序化材质/水面/墙体画库（纯 Pillow，确定性）。

2026-12-19 美化版：
* 地面在 96px 超采样上绘制后 LANCZOS 降到 48px/格（游戏内 2× NEAREST），
  砖缝/卵石/草叶更细腻；全局坐标排砖，跨格接缝连续；每块砖按 seed 做色差与磨损，控制重复感。
* 墙体：深黛瓦海退后（低对比坡面 + 脊线），贴院墙带才用蜂蜜金琉璃筒瓦；
  南/东/西开口侧保留窄立面（朱墙灰泥 + 白石下碱 + 瓦当），檐下投影到地面。
* 水面：玉青深浅渐变 + 大波纹/水光/浮沫；池岸白石压顶 + 湿边；断桥残桩更精细。
* 花木/小品不再程序画椭圆：真实主景素材由 `slice-cining-materials.py` 切出、
  `compose-cining-map.py` 从 `assets-src/cining-polish/slices/` 读取并作为独立立物导出。
"""
from __future__ import annotations

import math
import random
from collections import deque
from typing import Sequence

from PIL import Image, ImageDraw, ImageFilter

TILE = 48
SS = 2  # 地面超采样倍数（96 → 48）

P = {
    # 青灰主路 / 石板
    "joint": (52, 64, 66, 255),
    "joint_light": (120, 132, 130, 255),
    "stone": (112, 126, 128),
    "stone_alt": (104, 119, 122),
    "stone_light": (154, 168, 166),
    "stone_dark": (78, 94, 96),
    # 旧暖灰砖 / 花径
    "old": (137, 124, 106),
    "old_alt": (124, 111, 95),
    "old_light": (174, 160, 136),
    "path": (142, 129, 113),
    "path_alt": (128, 115, 100),
    "path_light": (182, 166, 142),
    # 露台 / 廊下
    "terrace": (156, 152, 134),
    "terrace_alt": (142, 140, 124),
    "terrace_light": (204, 198, 175),
    "corridor": (93, 108, 112),
    "corridor_alt": (82, 97, 101),
    "corridor_light": (142, 156, 156),
    "soil": (86, 76, 61),
    # 草土
    "grass": (74, 100, 72),
    "grass_dark": (42, 63, 48),
    "grass_light": (112, 138, 91),
    "moss": (80, 108, 70),
    "moss_light": (116, 142, 88),
    # 朱墙
    "wall": (142, 56, 46),
    "wall_light": (188, 86, 66),
    "wall_dark": (92, 36, 32),
    "plinth": (118, 122, 112),
    "plinth_light": (166, 168, 152),
    # 金琉璃 / 深瓦
    "gold": (168, 120, 54),
    "gold_light": (236, 190, 104),
    "gold_high": (252, 224, 152),
    "gold_dark": (98, 64, 26),
    "gold_deep": (62, 40, 20),
    "slate": (37, 54, 60),
    "slate_alt": (44, 64, 70),
    "slate_light": (82, 106, 110),
    "slate_dark": (20, 31, 37),
    "roof_shadow": (52, 40, 28),
    # 白石
    "white_stone": (190, 186, 168),
    "white_stone_light": (232, 226, 204),
    "white_stone_dark": (136, 134, 120),
    # 玉青水
    "water_deep": (19, 62, 72),
    "water": (37, 98, 102),
    "water_shallow": (88, 152, 138),
    "water_light": (172, 214, 196),
    "foam": (214, 236, 222),
    # 花木
    "bark": (84, 60, 45),
    "bark_dark": (48, 34, 27),
    "bark_light": (122, 94, 68),
    "leaf_dark": (34, 58, 43),
    "leaf": (58, 90, 58),
    "leaf_light": (106, 136, 80),
    "blossom_dark": (172, 90, 112),
    "blossom": (224, 142, 162),
    "blossom_light": (248, 202, 212),
    "blossom_white": (252, 240, 234),
    "peony_dark": (148, 52, 78),
    "peony": (210, 98, 126),
    "peony_light": (244, 180, 194),
    "peony_white": (250, 234, 228),
    "silk": (186, 38, 34),
    "silk_light": (236, 84, 62),
    "silk_dark": (112, 22, 24),
    "rock": (104, 110, 106),
    "rock_light": (146, 150, 142),
    "rock_dark": (68, 74, 72),
    "lantern": (248, 196, 104),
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


def _mix(a: Sequence[int], b: Sequence[int], t: float) -> tuple[int, int, int]:
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(3))


def _hash(seed: int, *parts: int) -> random.Random:
    return rng_for(seed, *parts)


def _down(img: Image.Image) -> Image.Image:
    return img.resize((TILE, TILE), Image.LANCZOS)


def _new_ss(color: Sequence[int]) -> tuple[Image.Image, ImageDraw.ImageDraw]:
    img = Image.new("RGBA", (TILE * SS, TILE * SS), rgba(color))
    return img, ImageDraw.Draw(img, "RGBA")


def _blotch(d: ImageDraw.ImageDraw, rng: random.Random, size: int, color, count: int, alpha=(14, 38), r=(10, 38)) -> None:
    for _ in range(count):
        x, y = rng.randrange(-10, size + 10), rng.randrange(-10, size + 10)
        rx, ry = rng.randrange(r[0], r[1]), rng.randrange(r[0], r[1])
        d.ellipse((x - rx, y - ry, x + rx, y + ry), fill=rgba(color, rng.randrange(alpha[0], alpha[1])))


# ------------------------------------------------------------------ 地面（96 超采样 → 48）
def ground_tile(code: str, c: int, r: int, seed: int = 0) -> Image.Image:
    """按地表码生成一格地面；全局坐标排砖，相邻格砖缝连续，跨格不出现直台阶。"""
    if code == "s":
        return _paving_tile(seed, c, r)
    if code == "t":
        return _terrace_tile(seed, c, r)
    if code == "m":
        return _corridor_tile(seed, c, r)
    if code == "o":
        return _old_tile(seed, c, r)
    if code == "f":
        return _path_tile(seed, c, r)
    if code == "g":
        return _grass_tile(seed, c, r)
    if code == "d":
        return _threshold_tile(seed, c, r)
    return _paving_tile(seed, c, r)


def _paving_tile(seed: int, c: int, r: int) -> Image.Image:
    """青灰大石板：两皮错缝，圆角磨边、块内色差、缝隙青苔与花纹磨损。"""
    W = TILE * SS
    img, d = _new_ss(P["joint"])
    rng = _hash(seed, 101)
    # 每格两皮，皮高 48(超采样)=24 源 px；砖宽 56
    bw, bh = 56, 48
    base_pal = [(112, 127, 130), (104, 120, 124), (120, 134, 134), (100, 116, 119), (117, 129, 128)]
    for k in range(2):
        gy = r * 2 + k
        oy = k * bh
        off = 28 if (gy % 2) else 0
        gx0 = c * W
        start = ((gx0 - off) // bw) * bw + off - bw
        for bx in range(start, gx0 + W + bw, bw):
            brng = _hash(seed, 202, gy, (bx - off) // bw)
            col = jitter(brng.choice(base_pal), 5, brng)
            lx = bx - gx0
            # 砖体
            d.rounded_rectangle((lx + 2, oy + 2, lx + bw - 3, oy + bh - 3), radius=4, fill=rgba(col, 255))
            # 左上受光倒角
            d.line((lx + 5, oy + 4, lx + bw - 8, oy + 4), fill=rgba(P["stone_light"], 88), width=2)
            d.line((lx + 4, oy + 7, lx + 4, oy + bh - 8), fill=rgba(P["stone_light"], 54), width=2)
            # 右下暗边
            d.line((lx + 6, oy + bh - 5, lx + bw - 6, oy + bh - 5), fill=rgba((50, 66, 69), 150), width=3)
            d.line((lx + bw - 5, oy + 7, lx + bw - 5, oy + bh - 6), fill=rgba((48, 64, 68), 120), width=2)
            # 石面水渍/磨痕（块内）
            for _ in range(brng.randrange(1, 4)):
                px = lx + brng.randrange(10, max(11, bw - 20))
                py = oy + brng.randrange(9, bh - 12)
                rx = brng.randrange(6, 20)
                d.ellipse((px, py, px + rx, py + brng.randrange(3, 8)), fill=rgba(brng.choice([(70, 92, 96), (156, 166, 158), (92, 114, 112)]), brng.randrange(16, 36)))
            # 缺角/崩边偶发
            if brng.random() < 0.16:
                cx0 = lx + brng.choice([4, bw - 15])
                cy0 = oy + brng.choice([4, bh - 13])
                d.ellipse((cx0, cy0, cx0 + brng.randrange(8, 15), cy0 + brng.randrange(5, 9)), fill=rgba((72, 88, 90), 170))
    # 跨砖缝的青苔/水渍：沿整格低透明度，不切断接缝
    _blotch(d, rng, W, P["moss"], 2, alpha=(18, 42), r=(8, 22))
    for _ in range(rng.randrange(0, 3)):
        # 苔从砖缝冒出
        jx = rng.choice([2, 28, 54, 82, 96]) + rng.randrange(-3, 4)
        jy = rng.choice([2, 48, 94]) + rng.randrange(-2, 3)
        for _ in range(rng.randrange(2, 5)):
            px, py = jx + rng.randrange(-7, 8), jy + rng.randrange(-3, 4)
            d.ellipse((px, py, px + rng.randrange(3, 9), py + rng.randrange(2, 5)), fill=rgba(rng.choice([P["moss"], P["moss_light"]]), rng.randrange(90, 165)))
    return _down(img)


def _terrace_tile(seed: int, c: int, r: int) -> Image.Image:
    """殿前露台：暖灰白大石板，柔光倒角、隐约回纹浅刻。"""
    W = TILE * SS
    img, d = _new_ss((104, 102, 88))
    rng = _hash(seed, 303)
    bw, bh = 96, 48
    pal = [(157, 152, 134), (148, 145, 128), (166, 160, 140), (142, 140, 125), (160, 156, 139)]
    for k in range(2):
        gy = r * 2 + k
        oy = k * bh
        off = 48 if (gy % 2) else 0
        gx0 = c * W
        start = ((gx0 - off) // bw) * bw + off - bw
        for bx in range(start, gx0 + W + bw, bw):
            brng = _hash(seed, 404, gy, (bx - off) // bw)
            col = jitter(brng.choice(pal), 4, brng)
            lx = bx - gx0
            d.rounded_rectangle((lx + 2, oy + 2, lx + bw - 3, oy + bh - 3), radius=3, fill=rgba(col, 255))
            d.line((lx + 4, oy + 4, lx + bw - 6, oy + 4), fill=rgba(P["terrace_light"], 130), width=2)
            d.line((lx + 4, oy + 6, lx + 4, oy + bh - 6), fill=rgba(P["terrace_light"], 66), width=2)
            d.line((lx + 6, oy + bh - 5, lx + bw - 6, oy + bh - 5), fill=rgba((74, 80, 72), 150), width=3)
            d.line((lx + bw - 5, oy + 6, lx + bw - 5, oy + bh - 6), fill=rgba((78, 82, 76), 120), width=2)
            # 石板内的淡花纹/石纹
            for _ in range(brng.randrange(1, 3)):
                px = lx + brng.randrange(12, max(13, bw - 36))
                py = oy + brng.randrange(9, bh - 12)
                d.ellipse((px, py, px + brng.randrange(14, 34), py + brng.randrange(3, 8)), fill=rgba(brng.choice([(120, 112, 94), (196, 188, 164), (132, 140, 130)]), brng.randrange(16, 38)))
            # 浅刻回纹（只在部分石板，低对比，不破坏整体安静）
            if brng.random() < 0.24:
                x0 = lx + 24
                y0 = oy + 13
                colr = rgba((92, 91, 78), 86)
                hi = rgba(P["terrace_light"], 80)
                for i in range(3):
                    xx = x0 + i * 14
                    d.line((xx, y0, xx + 10, y0), fill=colr, width=2)
                    d.line((xx + 10, y0, xx + 10, y0 + 14), fill=colr, width=2)
                    d.line((xx + 10, y0 + 14, xx + 3, y0 + 14), fill=colr, width=2)
                    d.line((xx + 1, y0 + 2, xx + 10, y0 + 2), fill=hi, width=1)
    _blotch(d, rng, W, (110, 106, 84), 2, alpha=(10, 26), r=(10, 26))
    return _down(img)


def _corridor_tile(seed: int, c: int, r: int) -> Image.Image:
    """廊下深青长条石板：竖向两列，每格格缝错位；每四行隔一段刻一枚团花纹。"""
    W = TILE * SS
    img, d = _new_ss((48, 62, 66))
    rng = _hash(seed, 505)
    pal = [(93, 108, 112), (86, 102, 106), (101, 115, 117), (82, 98, 103)]
    for col in range(2):
        lx = col * 48
        # 长条沿 y 延伸；每格内两列，色差按 c,r,col
        col_rng = _hash(seed, 606, c, r, col)
        base = jitter(col_rng.choice(pal), 5, col_rng)
        d.rounded_rectangle((lx + 2, 1, lx + 45, 95), radius=3, fill=rgba(base, 255))
        d.line((lx + 4, 3, lx + 44, 3), fill=rgba(P["corridor_light"], 92), width=2)
        d.line((lx + 4, 4, lx + 4, 93), fill=rgba(P["corridor_light"], 58), width=2)
        d.line((lx + 43, 5, lx + 43, 94), fill=rgba((30, 44, 48), 170), width=3)
        d.line((lx + 6, 94, lx + 42, 94), fill=rgba((34, 48, 52), 140), width=2)
        # 横向短缝（长条石分段，按行错位）
        for seg_y in ([24, 72] if (r + col) % 2 else [48]):
            gy = seg_y + rng.randrange(-2, 3)
            d.line((lx + 4, gy, lx + 42, gy), fill=rgba((34, 48, 52), 150), width=2)
            d.line((lx + 4, gy + 2, lx + 42, gy + 2), fill=rgba(P["corridor_light"], 42), width=1)
        for _ in range(2):
            px = lx + col_rng.randrange(8, 28)
            py = col_rng.randrange(10, 78)
            d.ellipse((px, py, px + col_rng.randrange(8, 18), py + col_rng.randrange(3, 7)), fill=rgba(col_rng.choice([(62, 84, 88), (128, 142, 140), (60, 82, 76)]), col_rng.randrange(18, 40)))
    # 团纹浅刻（沿用旧逻辑：r%4==0 且交替列）
    if r % 4 == 0 and (c + r // 4) % 2 == 0:
        cx0, cy0 = W / 2, W / 2
        d.ellipse((cx0 - 26, cy0 - 26, cx0 + 26, cy0 + 26), outline=rgba(P["corridor_light"], 105), width=3)
        d.ellipse((cx0 - 14, cy0 - 14, cx0 + 14, cy0 + 14), outline=rgba(P["corridor_light"], 82), width=2)
        for k in range(4):
            a = math.pi / 4 + k * math.pi / 2
            px, py = cx0 + math.cos(a) * 20, cy0 + math.sin(a) * 20
            d.ellipse((px - 5, py - 5, px + 5, py + 5), fill=rgba(P["corridor_light"], 95))
    _blotch(d, rng, W, P["moss"], 1, alpha=(18, 44), r=(8, 20))
    return _down(img)


def _old_tile(seed: int, c: int, r: int) -> Image.Image:
    """旧暖灰砖院落：小砖错缝（16×24 源 px），磨损缺角、苔缝。"""
    W = TILE * SS
    img, d = _new_ss((70, 62, 52))
    rng = _hash(seed, 707)
    bw, bh = 32, 48
    pal = [(137, 124, 106), (129, 116, 99), (146, 132, 112), (122, 110, 95), (140, 126, 108)]
    for k in range(2):
        gy = r * 2 + k
        oy = k * bh
        off = 16 if (gy % 2) else 0
        gx0 = c * W
        start = ((gx0 - off) // bw) * bw + off - bw
        for bx in range(start, gx0 + W + bw, bw):
            brng = _hash(seed, 808, gy, (bx - off) // bw)
            col = jitter(brng.choice(pal), 5, brng)
            lx = bx - gx0
            d.rounded_rectangle((lx + 2, oy + 2, lx + bw - 3, oy + bh - 3), radius=3, fill=rgba(col, 255))
            d.line((lx + 5, oy + 4, lx + bw - 7, oy + 4), fill=rgba(P["old_light"], 84), width=2)
            d.line((lx + 4, oy + 7, lx + 4, oy + bh - 7), fill=rgba(P["old_light"], 46), width=2)
            d.line((lx + 6, oy + bh - 5, lx + bw - 6, oy + bh - 5), fill=rgba((62, 54, 44), 150), width=2)
            if brng.random() < 0.22:
                px, py = lx + brng.choice([4, bw - 13]), oy + brng.choice([4, bh - 12])
                d.ellipse((px, py, px + brng.randrange(8, 14), py + brng.randrange(5, 8)), fill=rgba((88, 78, 64), 170))
            if brng.random() < 0.12:
                px = lx + brng.randrange(8, bw - 14)
                py = oy + brng.randrange(8, bh - 12)
                d.line((px, py, px + brng.randrange(5, 13), py + brng.randrange(-4, 5)), fill=rgba((78, 68, 56), 130), width=1)
    _blotch(d, rng, W, P["moss"], 2, alpha=(22, 48), r=(8, 22))
    for _ in range(rng.randrange(0, 3)):
        jx = rng.choice([2, 32, 64, 96]) + rng.randrange(-4, 5)
        jy = rng.choice([2, 48, 96]) + rng.randrange(-3, 4)
        for _ in range(rng.randrange(2, 5)):
            px, py = jx + rng.randrange(-7, 8), jy + rng.randrange(-3, 4)
            d.ellipse((px, py, px + rng.randrange(3, 9), py + rng.randrange(2, 5)), fill=rgba(rng.choice([P["moss"], P["moss_light"]]), rng.randrange(95, 170)))
    return _down(img)


def _path_tile(seed: int, c: int, r: int) -> Image.Image:
    """花径：暖灰细碎石与卵石打底，粉色落瓣散落。"""
    W = TILE * SS
    img, d = _new_ss((98, 86, 72))
    rng = _hash(seed, 909)
    # 碎石底：密集小卵石（径向排布 + 随机扰动）
    for gy in range(-1, 8):
        for gx in range(-1, 8):
            cx = gx * 15 + (8 if gy % 2 else 0) + rng.randrange(-3, 4)
            cy = gy * 14 + rng.randrange(-3, 4)
            rx, ry = rng.randrange(5, 9), rng.randrange(4, 7)
            col = jitter(rng.choice([(148, 132, 112), (162, 144, 122), (128, 114, 98), (172, 152, 130), (118, 104, 90)]), 6, rng)
            d.ellipse((cx - rx, cy - ry, cx + rx, cy + ry), fill=rgba(col, 245))
            d.arc((cx - rx + 1, cy - ry + 1, cx + rx - 1, cy + ry - 1), 195, 330, fill=rgba((208, 190, 162), 110), width=1)
    # 缝隙里的暗砂/苔
    _blotch(d, rng, W, (62, 54, 44), 5, alpha=(20, 44), r=(8, 18))
    _blotch(d, rng, W, P["moss"], 2, alpha=(24, 52), r=(8, 20))
    # 落瓣：粉白 3–8px 小椭圆，带高光
    for _ in range(rng.randrange(10, 18)):
        px, py = rng.randrange(2, W - 8), rng.randrange(2, W - 7)
        rx, ry = rng.randrange(3, 7), rng.randrange(2, 4)
        ang = rng.random() * math.pi
        col = rng.choice([(246, 190, 204), (250, 220, 224), (232, 156, 176), (252, 236, 232), (214, 132, 156)])
        petal = Image.new("RGBA", (rx * 2 + 4, ry * 2 + 4), (0, 0, 0, 0))
        pd = ImageDraw.Draw(petal)
        pd.ellipse((2, 2, 2 + rx * 2, 2 + ry * 2), fill=rgba(col, rng.randrange(185, 245)))
        pd.ellipse((3, 2, 2 + rx, 2 + ry), fill=rgba((255, 248, 246), 150))
        petal = petal.rotate(math.degrees(ang), resample=Image.Resampling.BICUBIC)
        img.alpha_composite(petal, (px - 2, py - 2))
    return _down(img)


def _grass_tile(seed: int, c: int, r: int) -> Image.Image:
    """草土/苔地：深橄榄绿底，草叶成簇、苔斑、小野花；不是亮绿块。"""
    W = TILE * SS
    img, d = _new_ss((54, 72, 52))
    rng = _hash(seed, 1010)
    # 土/苔大色块
    _blotch(d, rng, W, (42, 58, 44), 5, alpha=(40, 80), r=(12, 30))
    _blotch(d, rng, W, (74, 98, 62), 4, alpha=(40, 76), r=(10, 26))
    _blotch(d, rng, W, (92, 84, 64), 2, alpha=(30, 54), r=(6, 16))
    # 草叶（3–4 像素一簇）
    for gx in range(-1, 9):
        for gy in range(-1, 9):
            bx = gx * 12 + rng.randrange(-3, 4)
            by = gy * 12 + rng.randrange(4, 11)
            if rng.random() < 0.18:
                continue
            leaves = rng.randrange(3, 6)
            for _ in range(leaves):
                dx = rng.uniform(-5, 5)
                h = rng.uniform(8, 17)
                col = rng.choice([(52, 78, 54), (68, 96, 62), (86, 114, 72), (100, 128, 82), (44, 68, 50)])
                x0 = bx + rng.uniform(-2, 2)
                y0 = by + rng.uniform(-2, 2)
                d.line((x0, y0, x0 + dx, y0 - h), fill=rgba(col, rng.randrange(170, 235)), width=rng.choice([1, 2, 2]))
    # 小野花 / 落叶
    for _ in range(rng.randrange(1, 4)):
        px, py = rng.randrange(6, W - 6), rng.randrange(6, W - 6)
        col = rng.choice([(244, 236, 214), (236, 212, 124), (244, 196, 206), (208, 164, 180)])
        for dx, dy in ((0, 0), (-2, -1), (2, -1), (0, 2)):
            d.ellipse((px + dx - 2, py + dy - 2, px + dx + 2, py + dy + 2), fill=rgba(col, rng.randrange(190, 240)))
        d.ellipse((px - 1, py - 1, px + 1, py + 1), fill=rgba((224, 178, 84), 240))
    return _down(img)


def _threshold_tile(seed: int, c: int, r: int) -> Image.Image:
    """门洞格：白石门槛石 + 两侧门枕石（门扇由 C4 运行期绘制，不烘在这里）。"""
    W = TILE * SS
    img, d = _new_ss((132, 130, 116))
    rng = _hash(seed, 1111)
    _blotch(d, rng, W, (98, 102, 94), 3, alpha=(30, 70), r=(10, 30))
    # 门槛石（横向石条）
    d.rectangle((0, 30, W, 70), fill=rgba((188, 182, 162)))
    d.line((0, 30, W, 30), fill=rgba((238, 232, 210), 210), width=3)
    d.line((0, 36, W, 36), fill=rgba((220, 214, 192), 110), width=2)
    d.line((0, 68, W, 68), fill=rgba((92, 98, 90), 190), width=3)
    for gx in range(12, W, 24):
        d.line((gx + rng.randrange(-2, 3), 34, gx + rng.randrange(-2, 3), 66), fill=rgba((118, 118, 104), 140), width=2)
    # 石面浅刻
    d.ellipse((W / 2 - 22, 42, W / 2 + 22, 60), outline=rgba((222, 216, 194), 90), width=2)
    # 门枕石（左右）
    for x in (0, W - 14):
        d.rounded_rectangle((x, 22, x + 13, 82), radius=3, fill=rgba((174, 168, 150)))
        d.rounded_rectangle((x + 2, 24, x + 10, 80), radius=2, fill=rgba((214, 208, 188)))
        d.line((x, 82, x + 13, 82), fill=rgba((76, 84, 80), 180), width=2)
        d.line((x + 3, 30, x + 3, 74), fill=rgba((244, 238, 216), 140), width=2)
    return _down(img)


# 兼容旧 API 的轻量包装（compose 现在直接用 ground_tile）
def brick_tile(seed: int, *, moss: bool = False, **kw) -> Image.Image:
    return ground_tile("s", seed % 48, (seed // 48) % 72, seed)


def old_brick_tile(seed: int) -> Image.Image:
    return ground_tile("o", seed % 48, (seed // 48) % 72, seed)


def grass_tile(seed: int) -> Image.Image:
    return ground_tile("g", seed % 48, (seed // 48) % 72, seed)


def flower_path_tile(seed: int) -> Image.Image:
    return ground_tile("f", seed % 48, (seed // 48) % 72, seed)


def terrace_tile(seed: int) -> Image.Image:
    return ground_tile("t", seed % 48, (seed // 48) % 72, seed)


def corridor_tile(seed: int) -> Image.Image:
    return ground_tile("m", seed % 48, (seed // 48) % 72, seed)


def threshold_tile(seed: int) -> Image.Image:
    return ground_tile("d", seed % 48, (seed // 48) % 72, seed)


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
    """整片水面：玉青深浅渐变 + 大波纹光带 + 细碎水光 + 浮瓣（荷叶由合成脚本另贴素材）。"""
    if not water:
        return canvas
    ox, oy = origin
    dist = water_distance_field(water)
    maxd = max(dist.values()) if dist else 1
    base = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    bd = ImageDraw.Draw(base)
    for (c, r) in water:
        k = min(1.0, (dist[(c, r)] + 0.25) / (max(1, maxd) + 0.55))
        col = [int(P["water_shallow"][i] + (P["water_deep"][i] - P["water_shallow"][i]) * (k ** 0.85)) for i in range(3)]
        x, y = ox + c * tile, oy + r * tile
        bd.rectangle((x - 2, y - 2, x + tile + 1, y + tile + 1), fill=rgba(tuple(col)))
    base = base.filter(ImageFilter.GaussianBlur(max(8, tile * 0.42)))
    shape = Image.new("L", canvas.size, 0)
    sd = ImageDraw.Draw(shape)
    for (c, r) in water:
        x, y = ox + c * tile, oy + r * tile
        sd.rectangle((x, y, x + tile - 1, y + tile - 1), fill=255)
    base.putalpha(Image.composite(base.getchannel("A"), Image.new("L", canvas.size, 0), shape))
    canvas.alpha_composite(base)

    min_c = min(c for c, _ in water); max_c = max(c for c, _ in water)
    min_r = min(r for _, r in water); max_r = max(r for _, r in water)
    ripple = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    rd = ImageDraw.Draw(ripple, "RGBA")
    rng = rng_for(seed, len(water), 41)
    # 大波纹光带（宽而软）
    for i in range((max_r - min_r) * 2 + 2):
        y0 = oy + (min_r + i * 0.5) * tile + rng.uniform(-8, 8)
        amp = rng.uniform(1.4, 4.6)
        phase = rng.uniform(0, math.tau)
        pts = []
        for x in range(ox + min_c * tile, ox + (max_c + 1) * tile + 1, 10):
            pts.append((x, y0 + math.sin((x - ox) / 56 + phase) * amp))
        if len(pts) > 1:
            rd.line(pts, fill=rgba((176, 218, 202), rng.randrange(14, 30)), width=rng.choice([4, 5, 6]))
            rd.line(pts, fill=rgba((206, 236, 220), rng.randrange(22, 46)), width=1)
    # 短弧水纹
    for _ in range(len(water) * 3):
        c = rng.choice(sorted(water))
        x0 = ox + c[0] * tile + rng.randrange(4, tile - 24)
        y0 = oy + c[1] * tile + rng.randrange(4, tile - 8)
        ln = rng.randrange(12, 30)
        rd.arc((x0, y0, x0 + ln, y0 + rng.randrange(5, 9)), 200, 338, fill=rgba(P["foam"], rng.randrange(26, 74)), width=1)
    # 深色水影条（池心安静处）
    for _ in range(len(water)):
        c = rng.choice(sorted(water))
        x0 = ox + c[0] * tile + rng.randrange(4, tile - 20)
        y0 = oy + c[1] * tile + rng.randrange(4, tile - 6)
        ln = rng.randrange(10, 22)
        rd.arc((x0, y0, x0 + ln, y0 + 5), 200, 340, fill=rgba((12, 46, 56), rng.randrange(40, 75)), width=2)
    # 闪点
    for _ in range(len(water) * 2):
        c = rng.choice(sorted(water))
        x0 = ox + c[0] * tile + rng.randrange(4, tile - 6)
        y0 = oy + c[1] * tile + rng.randrange(4, tile - 6)
        a = rng.randrange(100, 190)
        rd.point((x0, y0), fill=rgba((240, 248, 236), a))
        rd.point((x0 + 1, y0), fill=rgba((240, 248, 236), a // 2))
    # 浮瓣
    for _ in range(max(12, len(water) * 2)):
        c = rng.choice(sorted(water))
        x0 = ox + c[0] * tile + rng.randrange(4, tile - 6)
        y0 = oy + c[1] * tile + rng.randrange(4, tile - 6)
        col = rng.choice([P["blossom"], P["blossom_light"], P["peony_light"], P["blossom_white"]])
        rx, ry = rng.randrange(2, 5), rng.randrange(1, 3)
        rd.ellipse((x0 - rx, y0 - ry, x0 + rx, y0 + ry), fill=rgba(col, rng.randrange(140, 220)))
        rd.ellipse((x0 - rx + 1, y0 - ry, x0, y0), fill=rgba((255, 248, 244), 100))
    # 贴边柔暗（让池心更深、岸边有湿影）
    for (c, r) in water:
        if dist[(c, r)] > 0:
            continue
        x, y = ox + c * tile, oy + r * tile
        for dc, dr in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            if (c + dc, r + dr) in water:
                continue
            if dc == 1:
                rd.rectangle((x + tile - 14, y, x + tile - 1, y + tile - 1), fill=rgba((10, 44, 52), 46))
            elif dc == -1:
                rd.rectangle((x, y, x + 13, y + tile - 1), fill=rgba((10, 44, 52), 46))
            elif dr == 1:
                rd.rectangle((x, y + tile - 14, x + tile - 1, y + tile - 1), fill=rgba((10, 44, 52), 46))
            else:
                rd.rectangle((x, y, x + tile - 1, y + 13), fill=rgba((10, 44, 52), 46))
    # 按水格 alpha 裁剪
    ripple.putalpha(Image.composite(ripple.getchannel("A"), Image.new("L", canvas.size, 0), shape))
    canvas.alpha_composite(ripple)
    return canvas


def draw_bank_edges(canvas: Image.Image, water: set[tuple[int, int]], tile: int, *, origin=(0, 0),
                    seed: int = 7) -> Image.Image:
    """池岸：水侧湿暗线 + 细沫；陆侧白石压顶（倒角高光、暗边、分缝、苔点）。"""
    ox, oy = origin
    layer = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer, "RGBA")
    rng = rng_for(seed, 47)
    for (c, r) in water:
        x, y = ox + c * tile, oy + r * tile
        for dc, dr in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            n = (c + dc, r + dr)
            if n in water:
                continue
            lx, ly = ox + n[0] * tile, oy + n[1] * tile
            if dc == 1:
                d.line((x + tile - 1, y, x + tile - 1, y + tile - 1), fill=rgba((16, 50, 56), 190), width=2)
                d.line((x + tile - 4, y, x + tile - 4, y + tile - 1), fill=rgba(P["foam"], 130), width=1)
                d.rectangle((lx, ly, lx + 5, ly + tile - 1), fill=rgba(P["white_stone"], 238))
                d.line((lx + 1, ly, lx + 1, ly + tile - 1), fill=rgba(P["white_stone_light"], 210), width=2)
                d.line((lx + 5, ly, lx + 5, ly + tile - 1), fill=rgba(P["joint"], 170), width=1)
                for gy in range(ly + 8, ly + tile, 24):
                    d.line((lx, gy, lx + 5, gy), fill=rgba(P["plinth"], 130), width=1)
            elif dc == -1:
                d.line((x, y, x, y + tile - 1), fill=rgba((16, 50, 56), 190), width=2)
                d.line((x + 3, y, x + 3, y + tile - 1), fill=rgba(P["foam"], 130), width=1)
                d.rectangle((lx + tile - 6, ly, lx + tile - 1, ly + tile - 1), fill=rgba(P["white_stone"], 238))
                d.line((lx + tile - 2, ly, lx + tile - 2, ly + tile - 1), fill=rgba(P["white_stone_light"], 200), width=2)
                d.line((lx + tile - 6, ly, lx + tile - 6, ly + tile - 1), fill=rgba(P["joint"], 160), width=1)
            elif dr == 1:
                d.line((x, y + tile - 1, x + tile - 1, y + tile - 1), fill=rgba((16, 50, 56), 190), width=2)
                d.line((x, y + tile - 4, x + tile - 1, y + tile - 4), fill=rgba(P["foam"], 130), width=1)
                d.rectangle((lx, ly, lx + tile - 1, ly + 5), fill=rgba(P["white_stone"], 238))
                d.line((lx, ly + 1, lx + tile - 1, ly + 1), fill=rgba(P["white_stone_light"], 200), width=2)
                d.line((lx, ly + 5, lx + tile - 1, ly + 5), fill=rgba(P["joint"], 160), width=1)
                for gx in range(lx + 8, lx + tile, 24):
                    d.line((gx, ly, gx, ly + 5), fill=rgba(P["plinth"], 130), width=1)
            else:
                d.line((x, y, x + tile - 1, y), fill=rgba((16, 50, 56), 190), width=2)
                d.line((x, y + 3, x + tile - 1, y + 3), fill=rgba(P["foam"], 130), width=1)
                d.rectangle((lx, ly + tile - 6, lx + tile - 1, ly + tile - 1), fill=rgba(P["white_stone"], 238))
                d.line((lx, ly + tile - 2, lx + tile - 1, ly + tile - 2), fill=rgba(P["white_stone_light"], 200), width=2)
                d.line((lx, ly + tile - 6, lx + tile - 1, ly + tile - 6), fill=rgba(P["joint"], 160), width=1)
            # 压顶石面的苔点/碎屑
            if rng.random() < 0.35:
                bx, by = lx + rng.randrange(6, tile - 6), ly + rng.randrange(6, tile - 6)
                rr = rng.randrange(1, 3)
                d.ellipse((bx - rr, by - rr * 0.6, bx + rr, by + rr * 0.6), fill=rgba(rng.choice([P["moss"], P["rock"]]), rng.randrange(140, 200)))
    canvas.alpha_composite(layer)
    return canvas


def draw_bridge_stubs(canvas: Image.Image, cells: set[tuple[int, int]], tile: int, *,
                      origin=(0, 0), water: set[tuple[int, int]] | None = None,
                      walls: set[tuple[int, int]] | None = None, seed: int = 7) -> Image.Image:
    """断桥残桩：只在桥格靠岸的一端画石桥台 + 伸进水里的一截断梁 + 铁环（完整桥面由 C4 画）。"""
    if not cells:
        return canvas
    water = water if water is not None else cells
    walls = walls or set()
    ox, oy = origin
    layer = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer, "RGBA")
    rng = rng_for(seed, 53)
    for (c, r) in sorted(cells):
        x, y = ox + c * tile, oy + r * tile
        for dc, dr in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            n = (c + dc, r + dr)
            if n in water or n in walls:
                continue
            if dc == 1:
                bx0 = x
                d.rectangle((bx0, y + 2, bx0 + 15, y + tile - 3), fill=rgba(P["white_stone"]))
                d.rectangle((bx0 + 1, y + 3, bx0 + 5, y + tile - 4), fill=rgba(P["white_stone_light"], 220))
                d.line((bx0 + 15, y + 2, bx0 + 15, y + tile - 3), fill=rgba((76, 86, 82), 200), width=2)
                d.line((bx0, y + 20, bx0 + 14, y + 20), fill=rgba(P["plinth"], 150))
                d.rectangle((bx0 + 16, y + 18, bx0 + 33, y + 28), fill=rgba((84, 62, 45)))
                d.line((bx0 + 16, y + 19, bx0 + 33, y + 19), fill=rgba(P["bark_light"], 210))
                for ex in (bx0 + 33, bx0 + 36):
                    d.point((ex, y + 21 + rng.randrange(0, 4)), fill=rgba(P["bark_dark"]))
                d.ellipse((bx0 + 30, y + 24, bx0 + 35, y + 29), outline=rgba((86, 92, 94), 235))
            elif dc == -1:
                bx0 = x + tile - 16
                d.rectangle((bx0, y + 2, x + tile - 1, y + tile - 3), fill=rgba(P["white_stone"]))
                d.rectangle((bx0 + 1, y + 3, bx0 + 5, y + tile - 4), fill=rgba(P["white_stone_light"], 220))
                d.line((bx0, y + 2, bx0, y + tile - 3), fill=rgba((76, 86, 82), 200), width=2)
                d.line((bx0, y + 20, x + tile - 1, y + 20), fill=rgba(P["plinth"], 150))
                d.rectangle((bx0 - 18, y + 18, bx0 - 2, y + 28), fill=rgba((84, 62, 45)))
                d.line((bx0 - 18, y + 19, bx0 - 2, y + 19), fill=rgba(P["bark_light"], 210))
                d.ellipse((bx0 - 23, y + 24, bx0 - 18, y + 29), outline=rgba((86, 92, 94), 235))
            elif dr == 1:
                d.rectangle((x + 2, y, x + tile - 3, y + 15), fill=rgba(P["white_stone"]))
                d.line((x + 2, y, x + tile - 3, y + 1), fill=rgba(P["white_stone_light"], 210))
                d.line((x + 2, y + 15, x + tile - 3, y + 15), fill=rgba((76, 86, 82), 200), width=2)
                d.rectangle((x + 18, y + 16, x + 28, y + 33), fill=rgba((84, 62, 45)))
                d.line((x + 19, y + 16, x + 19, y + 33), fill=rgba(P["bark_light"], 200))
                d.line((x + 24, y + 18, x + 24, y + 32), fill=rgba(P["bark_dark"], 150))
            else:
                d.rectangle((x + 2, y + tile - 16, x + tile - 3, y + tile - 1), fill=rgba(P["white_stone"]))
                d.line((x + 2, y + tile - 16, x + tile - 3, y + tile - 16), fill=rgba((76, 86, 82), 200), width=2)
                d.rectangle((x + 18, y + tile - 34, x + 28, y + tile - 17), fill=rgba((84, 62, 45)))
                d.line((x + 19, y + tile - 34, x + 19, y + tile - 17), fill=rgba(P["bark_light"], 200))
            d.arc((x + 12, y + 16, x + 38, y + 32), 200, 340, fill=rgba(P["foam"], 130))
    canvas.alpha_composite(layer)
    return canvas


# ------------------------------------------------------------------ 墙体 / 金瓦 / 朱墙
def draw_walls(canvas: Image.Image, walls: set[tuple[int, int]], tile: int, *, origin=(0, 0),
               doors: set[tuple[int, int]] | None = None, deep: set[tuple[int, int]] | None = None,
               seed: int = 13) -> Image.Image:
    """正交俯视宫墙：深黛瓦海退后、贴院金琉璃带、朱墙窄立面、瓦当与石下碱、檐影。"""
    if not walls:
        return canvas
    ox, oy = origin
    doors = doors or set()
    deep = deep or set()
    layer = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer, "RGBA")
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
        is_deep = (c, r) in deep

        # 大尺度亮度起伏（低频，打破逐格重复）
        sway = math.sin(c * 0.31 + r * 0.17) * 0.5 + math.sin(c * 0.11 - r * 0.23) * 0.5

        if is_deep:
            # 深黛青瓦海：竖向筒瓦垄（4 垄/格），低对比、大色面、偶发暗斑
            base = (36 + int(sway * 3), 52 + int(sway * 3), 58 + int(sway * 3))
            d.rectangle((x, y, x + tile - 1, y + tile - 1), fill=rgba(base, 255))
            for col in range(4):
                cx = x + col * 12
                shade = jitter((40, 58, 64), 3, rng)
                d.rectangle((cx, y, cx + 11, y + tile - 1), fill=rgba(shade, 255))
                d.line((cx, y, cx, y + tile - 1), fill=rgba((17, 28, 34), 215), width=1)
                d.line((cx + 3, y, cx + 3, y + tile - 1), fill=rgba((74, 98, 102), 150), width=2)
                d.line((cx + 6, y, cx + 6, y + tile - 1), fill=rgba((58, 82, 88), 80), width=1)
                d.line((cx + 10, y, cx + 10, y + tile - 1), fill=rgba((14, 25, 31), 200), width=1)
                # 筒瓦分节（错开两列）
                step = 12
                start_cy = (c * 6 + col * 6) % step
                for cy in range(start_cy, tile, step):
                    d.arc((cx + 1, y + cy - 3, cx + 10, y + cy + 3), 10, 170, fill=rgba((16, 27, 33), 130), width=1)
                    d.line((cx + 2, y + cy + 1, cx + 9, y + cy + 1), fill=rgba((90, 114, 116), 42))
            # 屋脊线：每 4 列一条较暗脊
            if c % 4 == 0 and (c - 1, r) not in deep:
                d.line((x + 1, y, x + 1, y + tile - 1), fill=rgba((16, 26, 32), 220), width=3)
                d.line((x + 4, y, x + 4, y + tile - 1), fill=rgba((96, 118, 116), 95), width=1)
            # 少量暗苔/水渍
            for _ in range(2):
                px, py = x + rng.randrange(2, tile - 6), y + rng.randrange(2, tile - 6)
                d.ellipse((px, py, px + rng.randrange(4, 9), py + rng.randrange(2, 5)), fill=rgba((20, 48, 44), rng.randrange(30, 62)))
            continue

        # ---- 金琉璃筒瓦：4 垄/格；每垄有受光高光带、背光暗边与横向分节
        for col in range(4):
            cx = x + col * 12
            tone = jitter(P["gold"], 5, rng)
            d.rectangle((cx, y, cx + 11, y + tile - 1), fill=rgba(tone, 255))
            # 筒瓦立体渐变（左暗-中高光-右暗）
            d.line((cx, y, cx, y + tile - 1), fill=rgba(P["gold_deep"], 215), width=1)
            d.line((cx + 1, y, cx + 1, y + tile - 1), fill=rgba(P["gold_dark"], 200), width=1)
            d.line((cx + 3, y, cx + 3, y + tile - 1), fill=rgba(P["gold_light"], 235), width=2)
            d.line((cx + 5, y, cx + 5, y + tile - 1), fill=rgba(P["gold_high"], 150), width=1)
            d.line((cx + 7, y, cx + 7, y + tile - 1), fill=rgba(P["gold"], 190), width=1)
            d.line((cx + 10, y, cx + 10, y + tile - 1), fill=rgba(P["gold_deep"], 210), width=2)
            # 横向瓦节（弧线，随 c 错缝）
            for cy in range((c * 5 + col * 3) % 12, tile, 12):
                d.line((cx + 1, y + cy, cx + 10, y + cy), fill=rgba(P["gold_dark"], 125), width=1)
                d.arc((cx + 1, y + cy - 2, cx + 10, y + cy + 4), 20, 160, fill=rgba(P["gold_high"], 95), width=1)
            # 少量旧瓦偏暗
            if rng.random() < 0.14:
                wy = rng.randrange(4, tile - 16)
                d.rectangle((cx + 2, y + wy, cx + 8, y + wy + rng.randrange(6, 12)), fill=rgba(P["gold_deep"], 48))
        # 正脊（北侧开口的墙边）
        if north_open:
            d.rectangle((x, y, x + tile - 1, y + 5), fill=rgba((92, 58, 24), 255))
            d.line((x, y + 1, x + tile - 1, y + 1), fill=rgba(P["gold_high"], 230), width=2)
            d.line((x, y + 5, x + tile - 1, y + 5), fill=rgba(P["gold_deep"], 230), width=2)
            # 脊上小兽/宝珠点缀（隔格）
            if (c + r) % 2 == 0:
                d.ellipse((x + 19, y - 2, x + 29, y + 5), fill=rgba(P["gold_light"], 235))
                d.ellipse((x + 22, y - 1, x + 26, y + 2), fill=rgba(P["gold_high"], 240))
                d.arc((x + 19, y + 1, x + 29, y + 7), 10, 170, fill=rgba(P["gold_deep"], 170), width=1)

        # ---- 南立面：檐口瓦当 + 朱墙灰泥 + 白石下碱 + 檐影
        if south_open:
            roof_bottom = y + 18
            # 檐口木枋暗带
            d.rectangle((x, roof_bottom, x + tile - 1, roof_bottom + 8), fill=rgba(P["gold_deep"], 255))
            # 瓦当一排（4 枚圆盘）
            for cx in range(x, x + tile, 12):
                d.ellipse((cx + 1, roof_bottom - 1, cx + 11, roof_bottom + 9), fill=rgba((126, 82, 34), 255))
                d.ellipse((cx + 2, roof_bottom, cx + 10, roof_bottom + 8), fill=rgba(P["gold_light"], 255))
                d.ellipse((cx + 4, roof_bottom + 1, cx + 8, roof_bottom + 5), fill=rgba(P["gold_high"], 245))
                d.point((cx + 6, roof_bottom + 4), fill=rgba(P["gold_deep"], 230))
            # 朱墙
            wy0 = roof_bottom + 8
            wy1 = y + tile - 9
            d.rectangle((x, wy0, x + tile - 1, wy1), fill=rgba((138, 54, 44), 255))
            # 檐下阴影 + 墙面竖向渐变（上暗下亮再压脚）
            for i, a in enumerate((135, 95, 64, 40, 22, 10)):
                d.line((x, wy0 + i, x + tile - 1, wy0 + i), fill=rgba((54, 24, 22), a))
            d.rectangle((x, wy0 + 8, x + tile - 1, wy1), fill=rgba((164, 68, 52), 26))
            d.line((x, wy1 - 2, x + tile - 1, wy1 - 2), fill=rgba((104, 38, 34), 120))
            # 抹灰云斑与竖向水渍
            for _ in range(5):
                px, py = x + rng.randrange(1, tile - 8), wy0 + rng.randrange(8, max(9, wy1 - wy0 - 3))
                d.ellipse((px, py, px + rng.randrange(4, 10), py + rng.randrange(1, 3)), fill=rgba(rng.choice([P["wall_dark"], P["wall_light"]]), rng.randrange(28, 64)))
            for _ in range(3):
                px = x + rng.randrange(2, tile - 3)
                d.line((px, wy0 + 8, px, min(wy1, wy0 + 8 + rng.randrange(4, 12))), fill=rgba((78, 30, 26), rng.randrange(50, 96)))
            # 白石下碱（2–3 块错缝）
            py0 = y + tile - 9
            d.rectangle((x, py0, x + tile - 1, y + tile - 1), fill=rgba((134, 136, 124), 255))
            for k, bx in enumerate(range(x, x + tile, 16)):
                d.rectangle((bx + 1, py0 + 1, min(x + tile - 1, bx + 15), y + tile - 2), fill=rgba((162, 162, 146) if k % 2 == 0 else (152, 152, 138), 255))
                d.line((bx + 1, py0 + 1, min(x + tile - 1, bx + 15), py0 + 1), fill=rgba((208, 204, 184), 160))
                d.line((bx, py0, bx, y + tile - 1), fill=rgba((78, 82, 76), 130))
            d.line((x, py0, x + tile - 1, py0), fill=rgba((224, 220, 198), 120), width=1)
            # 漏窗（低概率，保留）
            if rng.random() < 0.06:
                wx = x + rng.randrange(8, 24)
                wy = wy0 + 11
                d.rectangle((wx, wy, wx + 14, wy + 8), fill=rgba((62, 44, 32), 235))
                for i in range(3):
                    d.line((wx + 2 + i * 4, wy + 1, wx + 2 + i * 4, wy + 7), fill=rgba(P["gold_light"], 150))
                d.line((wx, wy + 4, wx + 14, wy + 4), fill=rgba(P["gold_light"], 130))
            # 南侧地面檐影（10px 渐变）
            for i in range(1, 11):
                a = int(96 * (1 - i / 11) ** 1.7)
                d.line((x, y + tile - 1 + i, x + tile - 1, y + tile - 1 + i), fill=rgba((12, 22, 26), a))
        # ---- 西/东立面（窄条，带瓦当/朱墙/石下碱）
        if west_open:
            d.rectangle((x, y, x + 9, y + tile - 1), fill=rgba(P["gold_deep"], 255))
            for cy in range(0, tile, 12):
                d.ellipse((x + 1, y + cy, x + 9, y + cy + 9), fill=rgba((126, 82, 34), 255))
                d.ellipse((x + 2, y + cy + 1, x + 6, y + cy + 6), fill=rgba(P["gold_light"], 240))
            d.rectangle((x, y + 10, x + 5, y + tile - 10), fill=rgba(P["wall_dark"], 255))
            d.rectangle((x + 1, y + 12, x + 3, y + tile - 12), fill=rgba(P["wall_light"], 70))
            d.rectangle((x, y + tile - 9, x + 9, y + tile - 1), fill=rgba(P["white_stone"], 255))
            d.line((x, y + tile - 9, x + 9, y + tile - 9), fill=rgba(P["white_stone_light"], 180))
        if east_open:
            d.rectangle((x + tile - 10, y, x + tile - 1, y + tile - 1), fill=rgba(P["gold_deep"], 255))
            for cy in range(0, tile, 12):
                d.ellipse((x + tile - 10, y + cy, x + tile - 2, y + cy + 9), fill=rgba((126, 82, 34), 255))
                d.ellipse((x + tile - 8, y + cy + 1, x + tile - 4, y + cy + 6), fill=rgba(P["gold_light"], 240))
            d.rectangle((x + tile - 6, y + 10, x + tile - 1, y + tile - 10), fill=rgba(P["wall_dark"], 255))
            d.rectangle((x + tile - 6, y + 12, x + tile - 4, y + tile - 12), fill=rgba(P["wall_light"], 70))
            d.rectangle((x + tile - 10, y + tile - 9, x + tile - 1, y + tile - 1), fill=rgba(P["white_stone"], 255))
            d.line((x + tile - 10, y + tile - 9, x + tile - 1, y + tile - 9), fill=rgba(P["white_stone_light"], 180))
    canvas.alpha_composite(layer)
    return canvas


# ------------------------------------------------------------------ 阴影 / 光
def draw_contact_shadow(canvas: Image.Image, x: float, y: float, rx: float, ry: float, *, alpha=96) -> None:
    pad = int(max(rx, ry) * 0.9) + 4
    w = int(rx * 2 + pad * 2)
    h = int(ry * 2 + pad * 2)
    small = Image.new("L", (max(1, w), max(1, h)), 0)
    ImageDraw.Draw(small).ellipse((pad, pad, pad + rx * 2, pad + ry * 2), fill=alpha)
    small = small.filter(ImageFilter.GaussianBlur(max(1, int(min(rx, ry) * 0.42))))
    patch = Image.new("RGBA", small.size, (18, 28, 30, 255))
    patch.putalpha(small)
    canvas.alpha_composite(patch, (int(x - rx - pad), int(y - ry - pad)))


def draw_soft_ellipse(canvas: Image.Image, x: float, y: float, rx: float, ry: float, color=(18, 30, 32), alpha=80, blur=None) -> None:
    draw_contact_shadow(canvas, x, y, rx, ry, alpha=alpha)


def draw_light_wash(canvas: Image.Image, *, alpha: int = 14) -> Image.Image:
    """整体暮春午后色调：左上暖金、右下冷青，低 alpha 仅提气氛。"""
    w, h = canvas.size
    small = Image.new("RGB", (16, 16))
    for y in range(16):
        for x in range(16):
            t = (x * 0.55 + y * 0.45) / 15
            # 左上暖金 → 中间中性 → 右下冷青
            if t < 0.5:
                k = t * 2
                col = (int(255 + (235 - 255) * k), int(238 + (228 - 238) * k), int(196 + (208 - 196) * k))
            else:
                k = (t - 0.5) * 2
                col = (int(235 + (108 - 235) * k), int(228 + (148 - 228) * k), int(208 + (160 - 208) * k))
            small.putpixel((x, y), col)
    overlay = small.resize((w, h), Image.BILINEAR).convert("RGBA")
    overlay.putalpha(alpha)
    canvas.alpha_composite(overlay)
    return canvas


# ------------------------------------------------------------------ 红绸（仍需运行时 4 帧）
def silk_patch(scale: float = 1.0, frame: int = 0, *, faded: bool = False) -> Image.Image:
    """一截打两个结的红绸（独立贴片，运行时摆动用）。36×34 源像素。"""
    alpha = 170 if faded else 248
    sway = [0, 2, 0, -2][frame % 4] * scale
    w = max(8, int(36 * scale))
    img = Image.new("RGBA", (w, int(34 * scale)), (0, 0, 0, 0))
    d = ImageDraw.Draw(img, "RGBA")
    cx, cy = w / 2, 8 * scale
    # 结一、结二（高光 + 暗边）
    for dx, col in ((-4 * scale, P["silk_dark"]), (-2 * scale, P["silk"]), (3 * scale, P["silk_light"]), (5 * scale, P["silk_dark"])):
        d.ellipse((cx + dx - 3 * scale, cy - 3 * scale, cx + dx + 3 * scale, cy + 3 * scale), fill=rgba(col, alpha))
    d.ellipse((cx - 4 * scale, cy - 3 * scale, cx - 1 * scale, cy - 1 * scale), fill=rgba((255, 150, 120), 160))
    # 尾带
    d.line((cx - 4 * scale, cy + 2 * scale, cx - 6 * scale + sway, cy + 20 * scale), fill=rgba(P["silk"], alpha), width=max(2, int(3 * scale)))
    d.line((cx + 4 * scale, cy + 2 * scale, cx + 7 * scale + sway, cy + 17 * scale), fill=rgba(P["silk_dark"], alpha), width=max(2, int(3 * scale)))
    d.line((cx - 6 * scale + sway, cy + 20 * scale, cx - 7 * scale + sway, cy + 23 * scale), fill=rgba(P["silk_light"], alpha), width=max(1, int(2 * scale)))
    d.line((cx + 7 * scale + sway, cy + 17 * scale, cx + 10 * scale + sway, cy + 19 * scale), fill=rgba(P["silk"], alpha), width=max(1, int(2 * scale)))
    return img
