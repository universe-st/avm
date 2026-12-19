#!/usr/bin/env python3
"""慈宁宫庭院战斗舞台（720×1280，纯 Pillow / 确定性）。

用途：`battle.cining` 的背景图，key `img.battle.ch01.cining_court`。

构图约定（与 battle 对齐，2026-12-19）
---------------------------------------
* 硬净空：x∈[80,640]、y∈[380,940] **只放低对比宫砖**，不摆花、不摆墙、不摆高光；
  11 点位与角色都落在这里（390×844 下 y≈600–910，最上排头顶≈400）。
* 净空以外：上带（y<380）放宫墙、金琉璃檐、月洞与垂枝；下带（y>940）放台阶、
  花径、牡丹与假山（战斗底部指令面板会盖住大半）。
* 夜色偏冷、檐口暖金；现有战斗会再压暗 18% 并叠斜光束，所以本体略提亮。
* 无人物、无点位圈、无朝向、无文字。

输出
----
    public/assets/img/battle/ch01/cining_court.webp   （720×1280, WebP q90）
    .tmp/cining-inspect/cining-court-preview.png      （取证缩略）
"""
from __future__ import annotations

import math
import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageEnhance

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public" / "assets" / "img" / "battle" / "ch01"
PREVIEW = ROOT / ".tmp" / "cining-inspect"

W, H = 720, 1280
S = 2  # 2× 超采样，最后 LANCZOS 回 720×1280
CW, CH = W * S, H * S
SEED = 20261219

# 夜色庭院调色（压暗 18% 后仍能读出石、墙、檐、花）
SKY_TOP = (18, 24, 34)
SKY_LOW = (36, 48, 58)
MIST = (96, 114, 118)
STONE = (126, 132, 130)
STONE_LIGHT = (166, 170, 160)
STONE_DARK = (86, 94, 90)
JOINT = (70, 78, 76)
MOSS = (72, 96, 66)
MOSS_LIGHT = (104, 128, 82)
WALL_RED = (132, 54, 44)
WALL_RED_LIGHT = (172, 82, 66)
WALL_RED_DARK = (86, 34, 30)
PLINTH = (120, 126, 118)
GOLD = (142, 106, 48)
GOLD_LIGHT = (212, 170, 88)
GOLD_DARK = (86, 62, 28)
ROOF = (46, 56, 62)
ROOF_LIGHT = (104, 116, 116)
PEONY_DARK = (118, 50, 72)
PEONY = (196, 112, 134)
PEONY_LIGHT = (238, 184, 198)
LEAF_DARK = (36, 58, 42)
LEAF = (58, 88, 58)
LANTERN = (236, 174, 96)

rng = random.Random(SEED)


def sc(v: float) -> int:
    return int(round(v * S))


def pts(points):
    return [(sc(x), sc(y)) for x, y in points]


def vgrad(size, stops):
    w, h = size
    img = Image.new("RGB", (1, h))
    px = img.load()
    stops = sorted(stops)
    for y in range(h):
        t = y / max(1, h - 1)
        for i in range(len(stops) - 1):
            t0, c0 = stops[i]
            t1, c1 = stops[i + 1]
            if t0 <= t <= t1:
                k = 0 if t1 == t0 else (t - t0) / (t1 - t0)
                px[0, y] = tuple(int(round(c0[j] + (c1[j] - c0[j]) * k)) for j in range(3))
                break
        else:
            px[0, y] = stops[-1][1]
    return img.resize((w, h), Image.BILINEAR)


def soft_mask(size, box, blur):
    m = Image.new("L", size, 0)
    ImageDraw.Draw(m).ellipse(box, fill=255)
    return m.filter(ImageFilter.GaussianBlur(blur))


def ellipse(d, box, fill, outline=None, width=1):
    d.ellipse([sc(box[0]), sc(box[1]), sc(box[2]), sc(box[3])], fill=fill, outline=outline, width=sc(width))


def poly(d, points, fill):
    d.polygon(pts(points), fill=fill)


def line(d, points, fill, width=1):
    d.line(pts(points), fill=fill, width=max(1, sc(width)))


def rect(d, box, fill, outline=None, width=1):
    d.rectangle([sc(box[0]), sc(box[1]), sc(box[2]), sc(box[3])], fill=fill, outline=outline, width=sc(width))


# ---------------------------------------------------------------- 背景与远殿
canvas = vgrad((CW, CH), [
    (0.00, SKY_TOP),
    (0.16, (28, 38, 48)),
    (0.30, SKY_LOW),
    (0.46, (54, 63, 66)),
    (0.60, (78, 86, 79)),
    (0.76, (92, 99, 88)),
    (1.00, (110, 113, 98)),
]).convert("RGBA")

img = canvas
d = ImageDraw.Draw(img, "RGBA")

# 远景重檐：两层，越远越淡。
def distant_roof(base_y: float, width: float, color, ridge_color, alpha=255):
    left = W / 2 - width / 2
    right = W / 2 + width / 2
    layer = Image.new("RGBA", (CW, CH), (0, 0, 0, 0))
    dd = ImageDraw.Draw(layer)
    # 屋面（梯形）+ 翘角
    poly(dd, [(left + 26, base_y), (left - 18, base_y + 46), (right + 18, base_y + 46), (right - 26, base_y)], color + (alpha,))
    poly(dd, [(left + 26, base_y - 34), (left - 6, base_y), (right + 6, base_y), (right - 26, base_y - 34)], (color[0] + 8, color[1] + 8, color[2] + 6, alpha))
    # 檐口受光边 + 金脊
    line(dd, [(left - 18, base_y + 46), (right + 18, base_y + 46)], (174, 140, 74, int(alpha * 0.55)), 2)
    line(dd, [(left + 22, base_y - 38), (right - 22, base_y - 38)], (186, 150, 76, int(alpha * 0.7)), 2)
    # 正脊
    line(dd, [(left + 20, base_y - 36), (right - 20, base_y - 36)], ridge_color + (alpha,), 3)
    for x in range(int(left + 34), int(right - 30), 18):
        line(dd, [(x, base_y - 32), (x - 8, base_y + 4)], (ridge_color[0], ridge_color[1], ridge_color[2], int(alpha * 0.28)), 1)
    # 檐下斗拱点
    for x in range(int(left + 40), int(right - 34), 34):
        rr = 3
        ellipse(dd, (x - rr, base_y + 24, x + rr, base_y + 30), (30, 26, 22, int(alpha * 0.8)))
    return layer

img.alpha_composite(distant_roof(186, 470, ROOF, ROOF_LIGHT, 205))
img.alpha_composite(distant_roof(300, 610, (64, 70, 68), (128, 136, 124), 235))

# 雾带（远殿之间）
for y, h, a in [(250, 70, 40), (330, 54, 46), (930, 90, 34)]:
    band = Image.new("L", (CW, CH), 0)
    bd = ImageDraw.Draw(band)
    bd.rectangle([0, sc(y), CW, sc(y + h)], fill=a)
    band = band.filter(ImageFilter.GaussianBlur(sc(26)))
    img.paste(MIST + (255,), (0, 0), band)

# ---------------------------------------------------------------- 宫墙 + 金琉璃檐
WALL_TOP, WALL_BOTTOM = 322, 372
# 墙顶金琉璃瓦：两排半圆瓦当 + 正脊
roof = Image.new("RGBA", (CW, CH), (0, 0, 0, 0))
rd = ImageDraw.Draw(roof)
rect(rd, (0, WALL_TOP - 26, W, WALL_TOP + 2), GOLD_DARK + (255,))
for row_y, tile in [(WALL_TOP - 24, 18), (WALL_TOP - 6, 16)]:
    x = -8
    while x < W + 16:
        ellipse(rd, (x, row_y, x + tile, row_y + tile), GOLD + (255,))
        ellipse(rd, (x + 2, row_y + 1, x + tile - 4, row_y + tile - 3), GOLD_LIGHT + (255,))
        ellipse(rd, (x + tile * 0.32, row_y + 2, x + tile * 0.68, row_y + tile * 0.5), (238, 204, 132, 190))
        # 瓦当圆钉
        ellipse(rd, (x + tile * 0.34, row_y + tile * 0.62, x + tile * 0.66, row_y + tile * 0.92), GOLD_DARK + (200,))
        x += tile
line(rd, [(0, WALL_TOP - 28), (W, WALL_TOP - 28)], (60, 44, 22, 255), 3)
# 檐口在墙面上投的暗影
for i in range(2, 12):
    line(rd, [(0, WALL_TOP + i), (W, WALL_TOP + i)], (20, 12, 10, 10 + i * 3), 1)
img.alpha_composite(roof)

# 红墙墙体
wall = Image.new("RGBA", (CW, CH), (0, 0, 0, 0))
wd = ImageDraw.Draw(wall)
rect(wd, (0, WALL_TOP, W, WALL_BOTTOM), WALL_RED_DARK + (255,))
rect(wd, (0, WALL_TOP + 4, W, WALL_BOTTOM - 8), WALL_RED + (255,))
# 灰砖下碱
rect(wd, (0, WALL_BOTTOM - 18, W, WALL_BOTTOM), PLINTH + (255,))
for x in range(0, W, 34):
    line(wd, [(x, WALL_BOTTOM - 18), (x, WALL_BOTTOM)], (78, 84, 78, 180), 2)
    line(wd, [(x + 4, WALL_BOTTOM - 12), (x + 30, WALL_BOTTOM - 12)], (154, 158, 144, 90), 1)
# 墙面竖向分缝与斑驳
for x in range(18, W, 74):
    line(wd, [(x, WALL_TOP + 8), (x, WALL_BOTTOM - 20)], (70, 28, 24, 120), 2)
for _ in range(90):
    x = rng.randrange(0, W)
    y = rng.randrange(WALL_TOP + 8, WALL_BOTTOM - 20)
    ellipse(wd, (x, y, x + rng.randrange(4, 14), y + rng.randrange(2, 5)), (62, 26, 22, rng.randrange(18, 48)))
# 墙脚泛潮
for y in range(WALL_BOTTOM - 26, WALL_BOTTOM):
    line(wd, [(0, y), (W, y)], (36, 34, 30, int((y - (WALL_BOTTOM - 26)) * 3.2)))

# 月洞（左侧镂空，透出后园暗部）——只做剪影，不摆高对比
gate_cx, gate_cy, gate_r = 176, 344, 74
# 先挖洞：把这一块清成背景色（略暗的后园）
hole = Image.new("L", (CW, CH), 0)
ImageDraw.Draw(hole).ellipse([sc(gate_cx - gate_r), sc(gate_cy - gate_r), sc(gate_cx + gate_r), sc(gate_cy + gate_r)], fill=255)
backdrop = Image.new("RGBA", (CW, CH), (20, 28, 28, 255))
# 洞内远景：一截枯枝与冷雾
bd = ImageDraw.Draw(backdrop)
for i in range(26):
    x0 = gate_cx - 60 + i * 5
    line(bd, [(x0, gate_cy + 64), (x0 + rng.randrange(-18, 18), gate_cy + 8 + rng.randrange(-14, 12))], (44, 52, 44, 235), 2)
for i in range(10):
    x0 = gate_cx - 54 + i * 12
    line(bd, [(x0, gate_cy + 30), (x0 + rng.randrange(-26, 26), gate_cy - 20)], (38, 46, 40, 210), 2)
wall.paste(backdrop, (0, 0), hole)
# 白石月洞圈
wd = ImageDraw.Draw(wall)
ellipse(wd, (gate_cx - gate_r - 7, gate_cy - gate_r - 7, gate_cx + gate_r + 7, gate_cy + gate_r + 7), None, (156, 158, 142, 255), 6)
ellipse(wd, (gate_cx - gate_r - 2, gate_cy - gate_r - 2, gate_cx + gate_r + 2, gate_cy + gate_r + 2), None, (80, 80, 68, 170), 2)
# 门洞下沿门槛
rect(wd, (gate_cx - gate_r - 10, WALL_BOTTOM - 8, gate_cx + gate_r + 10, WALL_BOTTOM + 2), (146, 148, 132, 255))

# 两侧朱柱（把墙段框住，避免整条红墙像一条色带）
for px in (30, W - 30):
    rect(wd, (px - 12, WALL_TOP - 6, px + 12, WALL_BOTTOM + 4), (112, 44, 38, 255))
    rect(wd, (px - 9, WALL_TOP - 4, px + 9, WALL_BOTTOM), (150, 62, 50, 255))
    rect(wd, (px - 15, WALL_TOP - 10, px + 15, WALL_TOP + 2), (72, 54, 30, 255))
    line(wd, [(px - 12, WALL_TOP + 4), (px + 12, WALL_TOP + 4)], (192, 154, 84, 160), 2)
    line(wd, [(px + 6, WALL_TOP + 6), (px + 6, WALL_BOTTOM)], (86, 30, 26, 130), 2)

# 右侧镂空花窗（冰裂纹）
win_left, win_right = 516, 648
rect(wd, (win_left, 300, win_right, 356), (58, 38, 30, 255))
for i in range(7):
    x = win_left + 8 + i * 18
    line(wd, [(x, 302), (x + rng.randrange(-6, 6), 354)], (128, 118, 92, 150), 2)
for j in range(3):
    y = 308 + j * 16
    line(wd, [(win_left + 6, y), (win_right - 6, y)], (128, 118, 92, 120), 2)
for i in range(1, 6):
    x = win_left + i * (win_right - win_left) / 6
    line(wd, [(x, 302), (x, 354)], (168, 148, 112, 140), 2)

# 檐下斗拱/椽头一排
for x in range(12, W, 46):
    rect(wd, (x, WALL_TOP + 2, x + 7, WALL_TOP + 13), (96, 70, 36, 235))
    line(wd, [(x + 3, WALL_TOP + 13), (x + 3, WALL_TOP + 22)], (64, 44, 24, 190), 2)

img.alpha_composite(wall)

# 垂枝：从画面上沿垂到墙前，左右不对称
branch = Image.new("RGBA", (CW, CH), (0, 0, 0, 0))
bd = ImageDraw.Draw(branch)


def branch_path(x0, y0, x1, y1, width, color, depth=0):
    midx = (x0 + x1) / 2 + rng.randrange(-20, 21)
    midy = (y0 + y1) / 2 + rng.randrange(-8, 9)
    line(bd, [(x0, y0), (midx, midy), (x1, y1)], color, width)
    if depth < 3:
        for _ in range(2):
            tx = x1 + rng.randrange(-80, 81)
            ty = y1 + rng.randrange(-26, 70)
            branch_path(x1, y1, tx, ty, max(1, width - 1), color, depth + 1)


for side, sx in [("left", -30), ("right", W + 20)]:
    direction = 1 if side == "left" else -1
    branch_path(sx, -10, sx + direction * 150, 70, 7, (28, 30, 24, 245))
    branch_path(sx + direction * 40, -10, sx + direction * 230, 40, 5, (30, 32, 24, 235))
# 少量花苞/叶，不抢中心
for _ in range(46):
    x = rng.randrange(0, W)
    y = rng.randrange(0, 160)
    if 250 < x < 470:
        continue
    if rng.random() < 0.5:
        ellipse(bd, (x, y, x + 5, y + 5), (150, 92, 108, 210))
    else:
        ellipse(bd, (x, y, x + 3, y + 6), (58, 82, 54, 220))
img.alpha_composite(branch)

# ---------------------------------------------------------------- 庭院地面
floor = Image.new("RGBA", (CW, CH), (0, 0, 0, 0))
fd = ImageDraw.Draw(floor)
# 地面底色：冷灰青砖，前景略暖；整体压住色相，避免和朱墙抢
for y in range(392, H, 4):
    t = min(1.0, max(0.0, (y - 392) / 780))
    r = int(98 + 12 * t)
    g = int(106 + 10 * t)
    b = int(104 + 5 * t)
    fd.rectangle([0, sc(y), CW, sc(y + 4)], fill=(r, g, b, 255))

# 宫砖：错缝大石板（96×44 逻辑 px），净空内极低对比
TILE_W, TILE_H = 96, 44
for row, y in enumerate(range(392, H + TILE_H, TILE_H)):
    offset = 0 if row % 2 == 0 else TILE_W // 2
    for x in range(-TILE_W, W + TILE_W, TILE_W):
        bx = x + offset
        tone = rng.randrange(-3, 4)
        base = (r + tone, g + tone, b + tone)
        fd.rectangle([sc(bx + 1), sc(y + 1), sc(bx + TILE_W - 1), sc(y + TILE_H - 1)], fill=base + (255,))
        # 上沿受光、下沿接缝
        line(fd, [(bx + 2, y + 1), (bx + TILE_W - 3, y + 1)], (r + 10, g + 10, b + 8, 40), 1)
        line(fd, [(bx + 1, y + TILE_H - 1), (bx + TILE_W - 1, y + TILE_H - 1)], (JOINT[0], JOINT[1], JOINT[2], 62), 1)
        line(fd, [(bx, y + 2), (bx, y + TILE_H - 2)], (JOINT[0], JOINT[1], JOINT[2], 52), 1)
img.alpha_composite(floor)

# 砖缝苔与湿痕：净空内控制在 alpha<26，避免高对比
detail = Image.new("RGBA", (CW, CH), (0, 0, 0, 0))
dd = ImageDraw.Draw(detail)
for _ in range(260):
    x = rng.randrange(0, W)
    y = rng.randrange(392, H)
    in_clean = 80 <= x <= 640 and 380 <= y <= 940
    a = rng.randrange(7, 15) if in_clean else rng.randrange(20, 58)
    green = rng.random() < 0.72
    color = (MOSS[0], MOSS[1], MOSS[2], a) if green else (70, 78, 72, a)
    ellipse(dd, (x, y, x + rng.randrange(5, 21), y + rng.randrange(2, 6)), color)
# 净空外的裂缝
for _ in range(26):
    x = rng.randrange(0, W)
    y = rng.randrange(392, H)
    if 80 <= x <= 640 and 380 <= y <= 940:
        continue
    line(dd, [(x, y), (x + rng.randrange(-42, 43), y + rng.randrange(-20, 21))], (58, 66, 62, 70), 1)
img.alpha_composite(detail)

# 远处墙根投影（只做一层很淡的接地，不破坏净空）
shadow = Image.new("L", (CW, CH), 0)
sd = ImageDraw.Draw(shadow)
sd.rectangle([0, sc(WALL_BOTTOM), CW, sc(WALL_BOTTOM + 48)], fill=72)
shadow = shadow.filter(ImageFilter.GaussianBlur(sc(22)))
img.paste((24, 30, 28, 255), (0, 0), shadow)

# ---------------------------------------------------------------- 下带：台阶、花径、牡丹、假山
lower = Image.new("RGBA", (CW, CH), (0, 0, 0, 0))
ld = ImageDraw.Draw(lower)

# 台阶（画面下三分之一，被指令面板盖住大半）
STEP_Y = 1006
for i in range(5):
    y = STEP_Y + i * 26
    rect(ld, (54 + i * 8, y, W - 54 - i * 8, y + 24), (118 + i * 4, 121 + i * 3, 108 + i * 3, 255))
    line(ld, [(54 + i * 8, y + 1), (W - 54 - i * 8, y + 1)], (168, 168, 148, 150), 1)
    line(ld, [(54 + i * 8, y + 24), (W - 54 - i * 8, y + 24)], (66, 70, 64, 160), 2)

# 花径：台阶前一条斜穿的花瓣带
for _ in range(300):
    x = rng.gauss(W * 0.5, 210)
    y = rng.gauss(986, 34)
    if not (20 < x < W - 20):
        continue
    r = rng.choice([2, 2, 3, 4])
    color = rng.choice([(206, 138, 152), (224, 170, 182), (178, 108, 128), (232, 204, 206)])
    ellipse(ld, (x, y, x + r, y + r * 0.7), color + (rng.randrange(120, 220),))

img.alpha_composite(lower)

# 牡丹丛（下角，虚化前景）
flower = Image.new("RGBA", (CW, CH), (0, 0, 0, 0))
fdw = ImageDraw.Draw(flower)


def peony(cx, cy, radius, tone=0):
    # 叶
    for i in range(10):
        a = math.tau * i / 10 + rng.random() * 0.4
        ex = cx + math.cos(a) * radius * 1.0
        ey = cy + math.sin(a) * radius * 0.55 + radius * 0.18
        ellipse(fdw, (ex - radius * 0.45, ey - radius * 0.26, ex + radius * 0.45, ey + radius * 0.26), LEAF_DARK + (235,))
        ellipse(fdw, (ex - radius * 0.34, ey - radius * 0.2, ex + radius * 0.34, ey + radius * 0.18), LEAF + (210,))
    # 花：三层花瓣
    for layer, (rr, col, alpha) in enumerate([
        (radius, PEONY_DARK, 235),
        (radius * 0.74, PEONY, 240),
        (radius * 0.48, PEONY_LIGHT, 245),
    ]):
        for i in range(9 - layer * 2):
            a = math.tau * i / (9 - layer * 2) + 0.2
            px = cx + math.cos(a) * rr * 0.36
            py = cy + math.sin(a) * rr * 0.2
            ellipse(fdw, (px - rr * 0.34, py - rr * 0.24, px + rr * 0.34, py + rr * 0.24), col + (alpha,))
    ellipse(fdw, (cx - radius * 0.14, cy - radius * 0.1, cx + radius * 0.14, cy + radius * 0.1), (246, 212, 148, 230))


for x, y, r in [(52, 968, 24), (104, 1006, 30), (24, 1040, 26), (664, 972, 25), (620, 1010, 31), (696, 1044, 27)]:
    peony(x, y, r)

img.alpha_composite(flower.filter(ImageFilter.GaussianBlur(sc(1.6))))

# 假山（左侧，压在花后）
rock = Image.new("RGBA", (CW, CH), (0, 0, 0, 0))
rd = ImageDraw.Draw(rock)


def rock_cluster(cx, cy, scale=1.0):
    blobs = [
        (-58, 12, 46, 34, (84, 92, 84)),
        (-20, -12, 56, 46, (96, 104, 94)),
        (26, 6, 44, 38, (74, 82, 76)),
        (-8, 30, 60, 26, (66, 74, 68)),
    ]
    for dx, dy, rx, ry, col in blobs:
        x0 = cx + dx * scale
        y0 = cy + dy * scale
        ellipse(rd, (x0 - rx * scale, y0 - ry * scale, x0 + rx * scale, y0 + ry * scale), col + (255,))
    for _ in range(26):
        x = cx + rng.randrange(int(-90 * scale), int(80 * scale))
        y = cy + rng.randrange(int(-50 * scale), int(50 * scale))
        line(rd, [(x, y), (x + rng.randrange(-18, 19) * scale, y + rng.randrange(-6, 15) * scale)], (48, 54, 50, 190), 1)
    for _ in range(10):
        x = cx + rng.randrange(int(-70 * scale), int(60 * scale))
        y = cy + rng.randrange(int(-40 * scale), int(30 * scale))
        ellipse(rd, (x, y, x + 10 * scale, y + 5 * scale), MOSS + (120,))


rock_cluster(24, 916, 1.15)
img.alpha_composite(rock.filter(ImageFilter.GaussianBlur(sc(0.8))))

# 石灯笼（右侧）
lantern = Image.new("RGBA", (CW, CH), (0, 0, 0, 0))
ldw = ImageDraw.Draw(lantern)
rect(ldw, (628, 884, 682, 900), (110, 112, 100, 255))
rect(ldw, (644, 850, 666, 886), (122, 124, 110, 255))
rect(ldw, (632, 826, 678, 852), (136, 136, 118, 255))
rect(ldw, (638, 832, 672, 848), (232, 186, 112, 210))
poly(ldw, [(626, 826), (684, 826), (670, 810), (640, 810)], (88, 90, 80, 255))
ellipse(ldw, (616, 812, 694, 840), None, (64, 66, 58, 90), 2)
img.alpha_composite(lantern)
# 灯笼暖光
glow = Image.new("L", (CW, CH), 0)
ImageDraw.Draw(glow).ellipse([sc(600), sc(790), sc(710), sc(900)], fill=110)
glow = glow.filter(ImageFilter.GaussianBlur(sc(38)))
img.paste(LANTERN + (255,), (0, 0), glow)

# ---------------------------------------------------------------- 月光、尘埃、暗角
# 斜月光（左上冷光，右下略暖）
light = Image.new("RGBA", (CW, CH), (0, 0, 0, 0))
lg = ImageDraw.Draw(light)
poly(lg, [(-40, -20), (250, -20), (470, H), (180, H)], (176, 202, 216, 20))
poly(lg, [(300, -20), (390, -20), (600, H), (510, H)], (196, 214, 220, 14))
light = light.filter(ImageFilter.GaussianBlur(sc(16)))
img.alpha_composite(light)

# 浮尘
dust = Image.new("RGBA", (CW, CH), (0, 0, 0, 0))
du = ImageDraw.Draw(dust)
for _ in range(130):
    x = rng.randrange(20, W - 20)
    y = rng.randrange(340, 1080)
    r = rng.choice([1, 1, 1, 2])
    a = rng.randrange(18, 54)
    ellipse(du, (x, y, x + r, y + r), (226, 230, 214, a))
img.alpha_composite(dust)

# 暗角（比战斗自身那层轻，避免叠成黑块）
vig = Image.new("L", (CW, CH), 0)
vg = ImageDraw.Draw(vig)
vg.rectangle([0, 0, CW, CH], fill=210)
vg.ellipse([sc(36), sc(10), sc(W - 36), sc(H + 120)], fill=0)
vig = vig.filter(ImageFilter.GaussianBlur(sc(70)))
img.paste((10, 14, 16, 255), (0, 0), vig)

# 轻微颗粒
noise = Image.effect_noise((CW, CH), 10).convert("L")
img.paste((0, 0, 0, 255), (0, 0), noise.point(lambda v: max(0, v - 208)))

# ---------------------------------------------------------------- 导出
final = img.convert("RGB").resize((W, H), Image.LANCZOS)
final = ImageEnhance.Contrast(final).enhance(1.02)
final = ImageEnhance.Color(final).enhance(1.04)
OUT.mkdir(parents=True, exist_ok=True)
PREVIEW.mkdir(parents=True, exist_ok=True)
final.save(OUT / "cining_court.webp", "WEBP", quality=90, method=6)
final.save(PREVIEW / "cining-court-preview.png")
print(f"cining_court.webp {W}x{H} -> {OUT / 'cining_court.webp'}")
