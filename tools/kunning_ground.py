#!/usr/bin/env python3
"""坤宁宫底图「地面 / 水面 / 全局投影」画法（2026-12-31 美术评审轮 · 批次 B/D）。

由 `tools/compose-kunning-map.py` 在三个固定位置调用（钩子行带 `[HOOK-GROUND]` 标记，compose 侧不要挪动）：

    paint_ground(img, ctx)    第 2/3 步之后：可重画全部非墙、非水格的地面（分区材质 / 牙石压边 / 贴地装饰）
    paint_water(img, ctx)     第 4 步：水面、岸影、倒影（御桥由 compose 统一绘制，本函数不画桥）
    paint_shadows(img, ctx)   第 5 步之后、立物接触影之前：屋面 / 宫墙 / 正殿投到地面与水面的软影

约定
----
* `img` 是 compose 的整张 RGBA 画布（COLS*S × CANVAS_ROWS*S，S=48 源 px/格，游戏 2× NEAREST 显示）。
  三个函数都**就地改 img**（alpha_composite / paste），不返回新图。
* `ctx` 只读快照字典：
    rows / terrain        64×88 字符串（碰撞字符 / 地表码 x s o g w b d t m）
    walls / water / grass_cells   分类格集合 (c, r)
    gates / points / props / zones   compose 解析出的门格、点位、立物、分区
    S / COLS / ROWS / P / A   源格像素、尺寸、调色板、cining_art 模块
    —— 仅 paint_shadows 时另有：
    roof_block_cells / lane_cells / main_hall_cells / courtyard_walls / lion_cells
* 只画**非墙格**（墙与屋面归 compose 的墙/屋面函数）；不得画立物本体（立物由运行时纹理绘制）。
* 不得改任何碰撞 / 地表码 / 立物表；不得写 public/ 与 src/（产物由 compose 统一写出）。
* 确定性：随机只用 `A.rng_for(seed, k)`，同一输入必须出同一张图。
* 亮度纪律：地面整体明度不得高于 2026-12-30 原地面（可走格平均亮度 ±6% 以内），
  避免与朱墙金瓦抢对比；投影只压暗不改色相（正片叠底式）。

实现要点（2026-12-31）
----------------------
* 地面：**只重画地表码 `s` / `o` 两类格**，按 `ctx["zones"]` 分区给 5 种材质（前庭青白石板 /
  南横街小条青砖 / 巷道夯土碎石 / 海棠院石板花径 / 御路暖金大砖），每种 3–4 个变体 + 低频明度起伏；
  材质交界压 3–5 源 px 白石牙石。砖面不再有蓝灰圆点（慈宁宫共用贴图不动）。
  整层画完后按「改前可走格平均亮度」做一次有界校准（GROUND_GAIN），给后面的投影留余量。
* 水面：先原样复用 2026-12-30 画法打底（`A.draw_water_region` + `A.draw_bank_edges`，seed=29），
  再叠岸影（光从左上 → 北/西岸重、南/东岸轻）、池心加深、御桥桥影、岸上像素的静态倒影。
  注意钩子顺序：paint_water 跑在第 5 步之前，此时墙/屋面**还没画**，所以这里的倒影源是北岸的
  压顶石 / 台基 / 御路；墙与屋面像素的倒影在 paint_shadows 里补一遍（按墙格掩码，只取墙/屋面像素）。
* 投影：光从左上 → 影落右下。正殿屋檐 22 源 px / 配殿屋面 18 源 px / 宫墙与火巷 10 源 px，
  软边正片叠底（中性灰系数，不改色相），只落在非墙格；门洞门槛封顶 30%、水面封顶 22%，
  正殿内殿红毯（室内）不接收；树冠另加一块低 alpha 的柔影（立物本体不画）。
"""
from __future__ import annotations

import math
from typing import Any

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

SEED = 20261231      # 本模块固定种子（独立于 compose 的 SEED）
SS = 2               # 地面超采样倍数（96 → 48 源 px，与 cining_art 一致）
W = 48 * SS          # 一格在超采样画布上的边长
GROUND_GAIN = 1.02   # 地面层亮度校准目标（相对改前可走格平均亮度），给投影压暗留余量
GAIN_LIMIT = 0.08    # 校准增益上下限（超出说明材质配色本身失准，宁可留偏也不硬拉）
REFL_H = 112         # 静态倒影长度（源 px，约 2.3 格）
REFL_ALPHA = 0.30    # 倒影贴岸处 alpha（低 alpha，随离岸距离衰减到 0）

# 不接收室外投影的格矩形 (c0, r0, c1, r1)（闭区间）。与墙/屋面代理约定：这几块由「门洞内前室纵深」和
# 「室内进深暗部」自己表现明暗，投影不再压，否则会叠黑。
#   正殿内殿与前廊 rows 16–20 cols 29–35；内门前室 rows 21–22 cols 30–34；偏门前室 rows 16–18 cols 55–57
NO_SHADOW_RECTS = ((29, 16, 35, 20), (30, 21, 34, 22), (55, 16, 57, 18))

# 回廊靠墙一缘：墙/屋面代理已在 m 格内画「檐下暗带」（西回廊 col 21 西缘 / 东回廊 col 43 东缘，宽 9 源 px、
# 最深约 28%）与柱影，本模块的宫墙投影在这条带里淡出到 0，避免叠加超过 30%。
GALLERY_BAND_COLS = ((21, "w"), (43, "e"))
GALLERY_BAND_W = 9     # 源 px
GALLERY_BAND_FADE = 8  # 源 px：9px 处为 0，到 17px 恢复全强度

# 外门门楼（墙/屋面代理画在 row 61 cols 30–34 的顶部 y 2928..2953：檐 + 门楣）是头顶的构件，不是受影地面 → 不压
OUTER_GATE_LINTEL = (30, 61, 34, 61, 0, 26)   # c0, r0, c1, r1（闭区间）, 行内 y0, y1（源 px，右端不含）

# 分区 id → 材质
ZONE_MATERIAL = {
    "forecourt": "slab", "poolCore": "slab",              # 前庭 / 池岸：大块青白石板
    "southStreet": "brick",                              # 南横街：小条青砖（错缝）
    "westAlley": "earth", "edictCourt": "earth",         # 东西巷 / 废谕偏院 / 值房后巷 / 长夹道：
    "backlane": "earth", "yangxinAlley": "earth",        #   夯土碎石 + 少量落叶
    "hydrangeaCourt": "garden",                          # 海棠影壁院：石板花径 + 落瓣
    "southEntrance": "imperial",                         # 南入口夹道：与御路同材质延续
}

# 5 种材质的 3–4 个变体（板 / 砖 / 碎石 / 夯土各自的色板）
_SLAB_PAL = [(144, 154, 155), (137, 147, 150), (152, 160, 159), (131, 143, 146)]
_BRICK_PAL = [(118, 127, 129), (110, 120, 123), (126, 134, 134), (104, 114, 118)]
_EARTH_BASE = (124, 105, 82)
_PEBBLE_PAL = [(146, 134, 116), (134, 122, 104), (154, 144, 126), (100, 88, 72), (116, 104, 90)]
_LEAF_PAL = [(172, 136, 64), (150, 106, 52), (180, 154, 80), (134, 98, 54)]
_GARDEN_GRAVEL = [(132, 120, 104), (146, 134, 116), (104, 94, 82), (120, 108, 94)]
_GARDEN_SLAB = [(142, 134, 122), (134, 127, 115), (150, 142, 128), (128, 122, 110)]
_IMPERIAL_PAL = [(195, 168, 118), (189, 162, 111), (202, 174, 124), (183, 158, 109)]


def _rgba(color, alpha: int = 255) -> tuple[int, int, int, int]:
    return (int(color[0]), int(color[1]), int(color[2]), int(alpha))


def _ss_canvas(color) -> tuple[Image.Image, ImageDraw.ImageDraw]:
    """一格的超采样画布。注意：必须是 RGB —— Pillow 在 RGBA 图上用 "RGBA" 画笔是**替换**像素（含 alpha）
    而不是混合，半透明细节会打出透明洞、露出下面的旧地面；RGB 图上 "RGBA" 画笔才是真 alpha 混合。"""
    im = Image.new("RGB", (W, W), (int(color[0]), int(color[1]), int(color[2])))
    return im, ImageDraw.Draw(im, "RGBA")


def _down(im: Image.Image) -> Image.Image:
    return im.resize((W // SS, W // SS), Image.LANCZOS)


# ------------------------------------------------------------------ 分区 → 材质
def _material_map(ctx: dict[str, Any]) -> dict[tuple[int, int], str]:
    """s / o 格 → 材质名。s 一律御路暖金大砖；o 按分区（小区优先），无分区格按就近规则兜底。"""
    terrain = ctx["terrain"]
    COLS, ROWS = int(ctx["COLS"]), int(ctx["ROWS"])
    zones = sorted(ctx["zones"], key=lambda z: (z["rect"][2] - z["rect"][0] + 1) * (z["rect"][3] - z["rect"][1] + 1))
    mats: dict[tuple[int, int], str] = {}
    for r in range(ROWS):
        for c in range(COLS):
            t = terrain[r][c]
            if t == "s":
                mats[(c, r)] = "imperial"
            elif t == "o":
                mat = None
                for z in zones:
                    c0, r0, c1, r1 = z["rect"]
                    if c0 <= c <= c1 and r0 <= r <= r1:
                        mat = ZONE_MATERIAL.get(z["id"])
                        if mat:
                            break
                if mat is None:
                    # 分区表没盖到的零散格（两区之间的 1 行窄缝 / 外门到南横街的夹道）：
                    # 南段归南横街青砖，东西两侧归巷道夯土，其余归前庭石板
                    if r >= 61:
                        mat = "brick"
                    elif c >= 46 or (c <= 18 and r >= 34):
                        mat = "earth"
                    else:
                        mat = "slab"
                mats[(c, r)] = mat
    return mats


def _near_wall(c: int, r: int, walls: set[tuple[int, int]]) -> bool:
    return any((c + dc, r + dr) in walls for dc, dr in ((1, 0), (-1, 0), (0, 1), (0, -1)))


# ------------------------------------------------------------------ 5 种地面材质（2× 超采样 → 48）
def _tile_slab(c: int, r: int, A, P, near_wall: bool) -> Image.Image:
    """前庭 / 池岸：青白大石板（48×24 源 px，错缝顺砌；4 种板面变体：素面 / 斜石纹 / 内缩刻线 / 发丝裂纹）。"""
    im, d = _ss_canvas((96, 108, 111))
    bw, bh = W, W // 2
    for k in range(2):
        gy = r * 2 + k
        oy = k * bh
        off = bh if gy % 2 else 0
        start = ((c * W - off) // bw) * bw + off - bw
        for bx in range(start, c * W + W + bw, bw):
            brng = A.rng_for(SEED, 11, gy, (bx - off) // bw)
            col = A.jitter(brng.choice(_SLAB_PAL), 4, brng)
            lx = bx - c * W
            d.rounded_rectangle((lx + 1, oy + 1, lx + bw - 2, oy + bh - 2), radius=3, fill=_rgba(col))
            # 左上受光倒角 / 右下暗边
            d.line((lx + 4, oy + 3, lx + bw - 6, oy + 3), fill=(198, 208, 206, 100), width=2)
            d.line((lx + 3, oy + 6, lx + 3, oy + bh - 7), fill=(198, 208, 206, 64), width=2)
            d.line((lx + 5, oy + bh - 4, lx + bw - 5, oy + bh - 4), fill=(66, 80, 84, 150), width=2)
            d.line((lx + bw - 4, oy + 5, lx + bw - 4, oy + bh - 6), fill=(66, 80, 84, 110), width=2)
            variant = brng.randrange(4)
            if variant == 1:      # 斜向细石纹
                for _ in range(brng.randrange(2, 4)):
                    sx, sy = lx + brng.randrange(12, bw - 30), oy + brng.randrange(8, bh - 12)
                    d.line((sx, sy, sx + brng.randrange(14, 26), sy + brng.randrange(-3, 4)),
                           fill=(118, 132, 136, brng.randrange(40, 64)), width=2)
            elif variant == 2:    # 板心内缩浅刻线
                d.rounded_rectangle((lx + 10, oy + 9, lx + bw - 11, oy + bh - 10), radius=2,
                                    outline=(178, 190, 190, 48), width=2)
            elif variant == 3:    # 发丝裂纹
                sx, sy = lx + brng.randrange(14, bw - 14), oy + brng.randrange(8, bh - 8)
                pts = [(sx, sy)]
                for _ in range(3):
                    sx += brng.randrange(-9, 10)
                    sy += brng.randrange(5, 11)
                    pts.append((sx, sy))
                d.line(pts, fill=(74, 88, 92, 96), width=1)
            # 低对比磨痕：扁长椭圆（绝不画圆点，避免 1:1 下像水渍）
            for _ in range(brng.randrange(1, 3)):
                px, py = lx + brng.randrange(10, bw - 34), oy + brng.randrange(9, bh - 14)
                d.ellipse((px, py, px + brng.randrange(14, 26), py + brng.randrange(2, 5)),
                          fill=_rgba(brng.choice([(118, 132, 135), (176, 188, 186)]), brng.randrange(14, 28)))
            if brng.random() < 0.12:   # 崩角
                # 缺棱：沿砖边一道短暗线。**不画圆点** —— 圆角缺口在 1:1 下就是一颗蓝灰圆点（正是要去掉的水渍感）
                if brng.random() < 0.5:
                    ex = lx + brng.randrange(10, bw - 26)
                    d.line((ex, oy + 1, ex + brng.randrange(8, 16), oy + 1), fill=(88, 102, 105, 190), width=2)
                else:
                    ey = oy + brng.randrange(8, bh - 18)
                    d.line((lx + 1, ey, lx + 1, ey + brng.randrange(6, 12)), fill=(88, 102, 105, 190), width=2)
    return _down(im)


def _tile_brick(c: int, r: int, A, P, near_wall: bool) -> Image.Image:
    """南横街：小条青砖（16×8 源 px，逐皮错缝；4 个色变体 + 偶发缺角）。"""
    im, d = _ss_canvas((58, 70, 74))
    bw, bh = W // 3, W // 6
    for k in range(6):
        gy = r * 6 + k
        oy = k * bh
        off = bw // 2 if gy % 2 else 0
        start = ((c * W - off) // bw) * bw + off - bw
        for bx in range(start, c * W + W + bw, bw):
            brng = A.rng_for(SEED, 21, gy, (bx - off) // bw)
            col = A.jitter(brng.choice(_BRICK_PAL), 4, brng)
            lx = bx - c * W
            d.rectangle((lx + 1, oy + 1, lx + bw - 2, oy + bh - 2), fill=_rgba(col))
            d.line((lx + 2, oy + 2, lx + bw - 3, oy + 2), fill=(164, 176, 178, 76), width=1)
            d.line((lx + 2, oy + bh - 3, lx + bw - 3, oy + bh - 3), fill=(40, 52, 56, 120), width=1)
            # 小条砖不画缺角：砖本来就小，缺口只会变成满地碎点
    return _down(im)


def _leaf(im: Image.Image, x: int, y: int, rng) -> None:
    """一片落叶（18×12 超采样小贴片旋转后贴上；带叶脉与受光面）。"""
    col = rng.choice(_LEAF_PAL)
    patch = Image.new("RGBA", (18, 12), (0, 0, 0, 0))
    pd = ImageDraw.Draw(patch, "RGBA")
    pd.ellipse((1, 2, 16, 9), fill=_rgba(col, 235))
    pd.line((2, 6, 15, 6), fill=(96, 68, 34, 150), width=1)
    pd.ellipse((3, 3, 9, 5), fill=(214, 186, 110, 120))
    patch = patch.rotate(rng.randrange(0, 180), resample=Image.Resampling.BICUBIC)
    im.paste(patch, (x - 9, y - 6), patch)


def _tile_earth(c: int, r: int, A, P, near_wall: bool) -> Image.Image:
    """巷道 / 偏院：夯土（全局对齐的分层纹）+ 碎石 + 少量落叶（贴墙脚更密）。"""
    im, d = _ss_canvas(_EARTH_BASE)
    rng = A.rng_for(SEED, 31, c, r)
    # 夯土分层纹：按全局行号 + 全局 64px（超采样）一段的起点排布，跨格连续；
    # 不用「本格 + 左右邻格各画一条」的写法 —— 那样每格左右两半的纹路密度不同，会出现 1–2 级的方块台阶
    for k in range(4):
        gy = r * 4 + k
        y = k * 24 + A.rng_for(SEED, 32, gy).randrange(-3, 4)
        i0 = (c * W) // 64
        for i in range(i0 - 1, i0 + 2):
            srng = A.rng_for(SEED, 33, gy, i)
            sx = i * 64 + srng.randrange(0, 40) - c * W
            ln = srng.randrange(34, 78)
            if sx + ln < 0 or sx >= W:
                continue
            d.line((sx, y, sx + ln, y + srng.randrange(-1, 2)), fill=(98, 80, 60, srng.randrange(14, 30)), width=2)
            d.line((sx, y + 2, sx + ln, y + 2), fill=(150, 130, 104, srng.randrange(10, 22)), width=1)
    # 碎石（整颗落在格内，不跨格）
    for _ in range(rng.randrange(8, 13)):
        big = rng.random() < 0.15     # 偶尔一块大一点的石头
        px, py = rng.randrange(12, W - 12), rng.randrange(10, W - 10)
        rx, ry = (rng.randrange(7, 11), rng.randrange(5, 8)) if big else (rng.randrange(3, 8), rng.randrange(2, 5))
        col = rng.choice(_PEBBLE_PAL)
        d.ellipse((px - rx, py - ry, px + rx, py + ry), fill=_rgba(col, 235))
        d.arc((px - rx + 1, py - ry + 1, px + rx - 1, py + ry - 1), 200, 330, fill=(206, 196, 176, 110), width=1)
        d.arc((px - rx + 1, py - ry + 1, px + rx - 1, py + ry - 1), 20, 150, fill=(70, 60, 48, 120), width=1)
    # 落叶：贴墙脚 50% 一片（另有 25% 再加一片），开阔处 20% 一片
    n_leaf = (1 if rng.random() < 0.5 else 0) + (1 if rng.random() < 0.25 else 0) if near_wall else (1 if rng.random() < 0.2 else 0)
    for _ in range(n_leaf):
        _leaf(im, rng.randrange(10, W - 10), rng.randrange(8, W - 8), rng)
    return _down(im)


def _tile_garden(c: int, r: int, A, P, near_wall: bool) -> Image.Image:
    """海棠影壁院：细碎石打底 + 圆角石板花径（错缝、宽缝露碎石）+ 落瓣。"""
    im, d = _ss_canvas((112, 101, 88))
    rng = A.rng_for(SEED, 41, c, r)
    for _ in range(52):   # 细碎石
        px, py = rng.randrange(2, W - 2), rng.randrange(2, W - 2)
        rx, ry = rng.randrange(2, 5), rng.randrange(1, 4)
        d.ellipse((px - rx, py - ry, px + rx, py + ry), fill=_rgba(rng.choice(_GARDEN_GRAVEL), 210))
    bw, bh = W, W // 2
    for k in range(2):
        gy = r * 2 + k
        oy = k * bh
        off = bh if gy % 2 else 0
        start = ((c * W - off) // bw) * bw + off - bw
        for bx in range(start, c * W + W + bw, bw):
            brng = A.rng_for(SEED, 42, gy, (bx - off) // bw)
            col = A.jitter(brng.choice(_GARDEN_SLAB), 3, brng)
            lx = bx - c * W
            d.rounded_rectangle((lx + 5, oy + 5, lx + bw - 6, oy + bh - 6), radius=9, fill=_rgba(col))
            d.arc((lx + 6, oy + 6, lx + bw - 7, oy + bh - 7), 190, 290, fill=(186, 178, 160, 110), width=2)
            d.arc((lx + 6, oy + 6, lx + bw - 7, oy + bh - 7), 10, 110, fill=(70, 64, 54, 130), width=2)
            for _ in range(brng.randrange(1, 3)):   # 板面浅磨痕
                px, py = lx + brng.randrange(16, bw - 40), oy + brng.randrange(12, bh - 16)
                d.ellipse((px, py, px + brng.randrange(12, 22), py + brng.randrange(2, 4)),
                          fill=_rgba(brng.choice([(112, 106, 94), (168, 160, 144)]), brng.randrange(10, 20)))
    # 缝里的苔
    for _ in range(rng.randrange(2, 5)):
        px, py = rng.choice([2, W // 2 - 2, W - 6]) + rng.randrange(-2, 3), rng.randrange(6, W - 6)
        d.ellipse((px - 3, py - 2, px + 3, py + 2), fill=_rgba(rng.choice([P["moss"], P["moss_light"]]), rng.randrange(70, 120)))
    # 落瓣
    for _ in range(rng.randrange(3, 7)):
        px, py = rng.randrange(7, W - 7), rng.randrange(6, W - 6)
        rx, ry = rng.randrange(4, 7), rng.randrange(2, 4)
        col = rng.choice([P["blossom"], P["blossom_light"], P["blossom_white"], P["peony_light"]])
        d.ellipse((px - rx, py - ry, px + rx, py + ry), fill=_rgba(col, rng.randrange(200, 245)))
        d.ellipse((px - rx + 1, py - ry, px, py), fill=(255, 248, 246, 150))
    return _down(im)


def _tile_imperial(c: int, r: int, A, P, near_wall: bool) -> Image.Image:
    """御路 / 南入口夹道：暖金大砖（24×48 源 px 竖向长砖，逐列错缝 → 纵向贯通的中轴）。"""
    im, d = _ss_canvas((120, 100, 66))
    bw, bh = W // 2, W
    for k in range(2):
        gx = c * 2 + k
        lx = k * bw
        off = bh // 2 if gx % 2 else 0
        start = ((r * W - off) // bh) * bh + off - bh
        for by in range(start, r * W + W + bh, bh):
            brng = A.rng_for(SEED, 51, gx, (by - off) // bh)
            col = A.jitter(brng.choice(_IMPERIAL_PAL), 3, brng)
            ly = by - r * W
            d.rounded_rectangle((lx + 1, ly + 1, lx + bw - 2, ly + bh - 2), radius=3, fill=_rgba(col))
            d.line((lx + 3, ly + 4, lx + 3, ly + bh - 6), fill=(236, 216, 168, 96), width=2)
            d.line((lx + 5, ly + 3, lx + bw - 6, ly + 3), fill=(236, 216, 168, 60), width=2)
            d.line((lx + bw - 4, ly + 5, lx + bw - 4, ly + bh - 5), fill=(104, 82, 46, 130), width=2)
            d.line((lx + 5, ly + bh - 4, lx + bw - 6, ly + bh - 4), fill=(104, 82, 46, 110), width=2)
            for _ in range(brng.randrange(1, 3)):   # 纵向细石纹
                sx, sy = lx + brng.randrange(8, bw - 8), ly + brng.randrange(8, bh - 34)
                d.line((sx, sy, sx + brng.randrange(-2, 3), sy + brng.randrange(14, 32)),
                       fill=(150, 124, 80, brng.randrange(14, 30)), width=2)
    return _down(im)


_TILE_PAINTERS = {
    "slab": _tile_slab,
    "brick": _tile_brick,
    "earth": _tile_earth,
    "garden": _tile_garden,
    "imperial": _tile_imperial,
}


# ------------------------------------------------------------------ 低频明度起伏 + 亮度校准
def _tone_field(size: tuple[int, int], A) -> np.ndarray:
    """低频明度起伏系数场：粗场约 ±3%（特征尺寸 6–7 格）× 细场约 ±3%（约 2 格），BICUBIC 放大保证平滑无接缝。
    幅度刻意保守：太大会让中轴左右两半出现肉眼可见的明暗偏心，像渲染出错而不是自然风化。"""
    w, h = size
    rng = A.rng_for(SEED, 77)
    coarse = Image.new("L", (10, 14))
    coarse.putdata([128 + rng.randrange(-4, 5) for _ in range(10 * 14)])
    fine = Image.new("L", (32, 44))
    fine.putdata([128 + rng.randrange(-4, 5) for _ in range(32 * 44)])
    return (np.asarray(coarse.resize((w, h), Image.BICUBIC), np.float32) / 128.0
            * np.asarray(fine.resize((w, h), Image.BICUBIC), np.float32) / 128.0)


def _luma(rgb: np.ndarray) -> np.ndarray:
    return rgb[..., 0] * 0.299 + rgb[..., 1] * 0.587 + rgb[..., 2] * 0.114


def _tone_and_calibrate(layer: Image.Image, img: Image.Image, mats: dict[tuple[int, int], str], A, S: int) -> tuple[Image.Image, dict[str, float]]:
    """给地面层乘低频起伏，再按改前可走格平均亮度做一次有界校准。返回 (新图层, 实测数字)。"""
    arr = np.asarray(layer, np.float32)
    h, w = arr.shape[:2]
    mask = np.zeros((h, w), bool)
    for (c, r) in mats:
        mask[r * S:(r + 1) * S, c * S:(c + 1) * S] = True
    base = np.asarray(img.convert("RGB"), np.float32)
    luma_before = float(_luma(base)[mask].mean())
    del base
    rgb = arr[..., :3] * _tone_field((w, h), A)[..., None]
    luma_after = float(_luma(rgb)[mask].mean())
    gain = min(1.0 + GAIN_LIMIT, max(1.0 - GAIN_LIMIT, luma_before * GROUND_GAIN / luma_after))
    arr[..., :3] = rgb * gain
    out = Image.fromarray(np.clip(arr + 0.5, 0, 255).astype(np.uint8))
    stats = {"luma_before": luma_before, "luma_after_tone": luma_after, "gain": gain}
    return out, stats


# ------------------------------------------------------------------ 材质交界牙石
def _draw_curbs(layer: Image.Image, mats: dict[tuple[int, int], str], ctx: dict[str, Any]) -> None:
    """牙石压边（只画在 s / o 格上）：
    * s 与非 s 邻格交界：沿用 2026-12-30 的 5 源 px 白石边线（门洞格除外；同为御路材质的邻格不画）；
    * 两种 o 材质交界：交界两侧各 2 源 px（合 4 源 px）带分缝的牙石带。
    """
    S = int(ctx["S"])
    COLS, ROWS = int(ctx["COLS"]), int(ctx["ROWS"])
    terrain = ctx["terrain"]
    gates = {tuple(x) for g in ctx["gates"].values() for x in g}
    # layer 是 RGBA：ImageDraw 在 RGBA 图上是替换不是混合，所以牙石一律用不透明色（高光 / 暗线预先算好）
    d = ImageDraw.Draw(layer)
    cw = 5
    for (c, r), mat in mats.items():
        x, y = c * S, r * S
        if terrain[r][c] == "s":
            def need(nb: tuple[int, int]) -> bool:
                nc, nr = nb
                if not (0 <= nc < COLS and 0 <= nr < ROWS):
                    return False
                if terrain[nr][nc] == "s" or nb in gates:
                    return False
                return mats.get(nb) != "imperial"
            if need((c - 1, r)):
                d.rectangle((x, y, x + cw - 1, y + S - 1), fill=(188, 185, 170))
                d.rectangle((x + 1, y, x + cw - 2, y + S - 1), fill=(214, 210, 196))
                d.line((x + 1, y, x + 1, y + S), fill=(240, 237, 224), width=1)
                d.line((x + cw - 1, y, x + cw - 1, y + S), fill=(136, 134, 122), width=1)
            if need((c + 1, r)):
                d.rectangle((x + S - cw, y, x + S - 1, y + S - 1), fill=(188, 185, 170))
                d.rectangle((x + S - cw + 1, y, x + S - 2, y + S - 1), fill=(214, 210, 196))
                d.line((x + S - cw + 1, y, x + S - cw + 1, y + S), fill=(240, 237, 224), width=1)
                d.line((x + S - 1, y, x + S - 1, y + S), fill=(136, 134, 122), width=1)
            if need((c, r - 1)):
                d.rectangle((x, y, x + S - 1, y + cw - 1), fill=(194, 191, 176))
                d.rectangle((x, y + 1, x + S - 1, y + cw - 2), fill=(220, 216, 202))
                d.line((x, y + 1, x + S, y + 1), fill=(242, 239, 226), width=1)
                d.line((x, y + cw - 1, x + S, y + cw - 1), fill=(140, 138, 126), width=1)
            if need((c, r + 1)):
                d.rectangle((x, y + S - cw, x + S - 1, y + S - 1), fill=(188, 185, 170))
                d.rectangle((x, y + S - cw, x + S - 1, y + S - 2), fill=(214, 210, 196))
                d.line((x, y + S - cw, x + S, y + S - cw), fill=(240, 237, 224), width=1)
            continue
        for dc, dr in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            nb = (c + dc, r + dr)
            nm = mats.get(nb)
            if nm is None or nm == mat or terrain[nb[1]][nb[0]] == "s":
                continue   # s 侧已有 5px 牙石；同材质 / 非 s-o 邻格不画
            if dc == 1:
                box = (x + S - 2, y, x + S - 1, y + S - 1)
                d.rectangle(box, fill=(190, 187, 172))
                d.line((x + S - 2, y, x + S - 2, y + S), fill=(236, 233, 220), width=1)
                for gy in range(y + 11, y + S, 12):
                    d.line((x + S - 2, gy, x + S - 1, gy), fill=(150, 148, 136), width=1)
            elif dc == -1:
                box = (x, y, x + 1, y + S - 1)
                d.rectangle(box, fill=(190, 187, 172))
                d.line((x, y, x, y + S), fill=(236, 233, 220), width=1)
                for gy in range(y + 11, y + S, 12):
                    d.line((x, gy, x + 1, gy), fill=(150, 148, 136), width=1)
            elif dr == 1:
                box = (x, y + S - 2, x + S - 1, y + S - 1)
                d.rectangle(box, fill=(190, 187, 172))
                d.line((x, y + S - 2, x + S, y + S - 2), fill=(236, 233, 220), width=1)
                for gx in range(x + 11, x + S, 12):
                    d.line((gx, y + S - 2, gx, y + S - 1), fill=(150, 148, 136), width=1)
            else:
                box = (x, y, x + S - 1, y + 1)
                d.rectangle(box, fill=(190, 187, 172))
                d.line((x, y, x + S, y), fill=(236, 233, 220), width=1)
                for gx in range(x + 11, x + S, 12):
                    d.line((gx, y, gx, y + 1), fill=(150, 148, 136), width=1)


def paint_ground(img: Image.Image, ctx: dict[str, Any]) -> None:
    """分区地面材质、材质交界牙石、贴地装饰（落叶 / 落瓣 / 苔痕）。只重画地表码 s / o。"""
    A = ctx["A"]
    P = ctx["P"]
    S = int(ctx["S"])
    mats = _material_map(ctx)
    if mats:
        walls = ctx["walls"]
        layer = Image.new("RGBA", img.size, (0, 0, 0, 0))
        for (c, r), mat in mats.items():
            layer.paste(_TILE_PAINTERS[mat](c, r, A, P, _near_wall(c, r, walls)), (c * S, r * S))
        layer, stats = _tone_and_calibrate(layer, img, mats, A, S)
        _draw_curbs(layer, mats, ctx)
        img.alpha_composite(layer)
        print(f"[kunning-ground] 地面 {len(mats)} 格（s {sum(1 for v in mats.values() if v == 'imperial')} / o {sum(1 for v in mats.values() if v != 'imperial')}）"
              f" 改前可走格亮度 {stats['luma_before']:.2f} → 起伏后 {stats['luma_after_tone']:.2f} × 校准增益 {stats['gain']:.4f}")
    # 绿篱花池：画在地面层之后、墙/屋面之前——压到墙格上的那几像素会被后面的宫墙自然盖掉。
    _draw_planter_beds(img, ctx)
    # 花圃草床贴地细节（2027-01-01 两宫补景轮）：碎花点 / 苔点 / 细叶 / 落瓣 + 花坛外沿铺地落瓣。
    _draw_flowerbed_details(img, ctx)
    return None


# 绿篱花池（2026-12-31 用户真机反馈「你让这玩意儿长地砖上是什么意思」）：
# 绿篱原来直接坐在地砖上，像从砖缝里长出来；现在每丛脚下画一方汉白玉围边花池（池内深褐泥土），
# 画法与 compose 的 `draw_square_tree_pits` 同一套（6 源 px 直角白石边 + 方角柱头石 + 柔影），只画不改碰撞。
PLANTER_NAMES = ("hedge",)
PLANTER_EXP_X = 7       # 源 px：外框比绿篱贴图左右各外扩（= 14 设计 px，压到邻格一点点）
PLANTER_EXP_TOP = 7     # 源 px：上缘外扩（贴图顶部本来有 9 源 px 透明边，泥土从这里露出来）
PLANTER_EXP_BOTTOM = 5  # 源 px：下缘外扩
PLANTER_RIM = 6         # 源 px：白石边宽（与树池一致）


def _draw_planter_beds(img: Image.Image, ctx: dict[str, Any]) -> None:
    """给 PLANTER_NAMES 里的立物画围边花池。贴图与底座盒仍由 compose / 运行时负责，这里只画地面装饰。"""
    S = int(ctx["S"])
    A = ctx["A"]
    beds = [p for p in (ctx.get("props") or []) if p.get("name") in PLANTER_NAMES]
    if not beds:
        return
    sh_lay = Image.new("RGBA", img.size, (0, 0, 0, 0))
    sd = ImageDraw.Draw(sh_lay)
    lay = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    rim = PLANTER_RIM
    stone, stone_hi, stone_lo = (212, 208, 194, 255), (246, 242, 228, 255), (172, 168, 154, 255)
    for p in beds:
        c, r = p["at"]
        x_src = (c + 0.5) * S + float(p.get("offsetX", 0)) / 2.0
        y_src = (r + 1) * S
        w_src, h_src = float(p["w"]) / 2.0, float(p["h"]) / 2.0
        x0 = int(round(x_src - w_src / 2 - PLANTER_EXP_X))
        x1 = int(round(x_src + w_src / 2 + PLANTER_EXP_X))
        y0 = int(round(y_src - h_src - PLANTER_EXP_TOP))
        y1 = int(round(y_src + PLANTER_EXP_BOTTOM))
        sd.rounded_rectangle((x0 + 3, y0 + 4, x1 + 3, y1 + 4), radius=4, fill=(18, 14, 10, 58))
        # 外框石材与内圈泥土（全部 alpha=255 顺序覆盖，无透明洞）
        d.rounded_rectangle((x0, y0, x1, y1), radius=3, fill=(132, 128, 116, 255))
        d.rounded_rectangle((x0 + rim, y0 + rim, x1 - rim, y1 - rim), radius=2, fill=(66, 48, 32, 255))
        rng = A.rng_for(SEED, 913, c, r)
        for _ in range(int((x1 - x0) * (y1 - y0) / 60)):
            tx = rng.uniform(x0 + rim + 1, x1 - rim - 1)
            ty = rng.uniform(y0 + rim + 1, y1 - rim - 1)
            col = rng.choice([(74, 54, 38, 255), (46, 32, 22, 255), (86, 64, 44, 255)])
            d.ellipse((tx - 1.2, ty - 0.8, tx + 1.2, ty + 0.8), fill=col)
        # 四边白石条（顶亮底暗）+ 方角柱头石
        d.rectangle((x0, y0, x1, y0 + rim - 1), fill=stone)
        d.line((x0, y0 + 1, x1, y0 + 1), fill=stone_hi, width=1)
        d.rectangle((x0, y1 - rim, x1, y1 - 1), fill=stone)
        d.line((x0, y1 - 1, x1, y1 - 1), fill=stone_lo, width=1)
        d.rectangle((x0, y0, x0 + rim - 1, y1), fill=stone)
        d.line((x0 + 1, y0, x0 + 1, y1), fill=stone_hi, width=1)
        d.rectangle((x1 - rim, y0, x1, y1), fill=stone)
        d.line((x1 - 1, y0, x1 - 1, y1), fill=stone_lo, width=1)
        for ccx, ccy in ((x0, y0), (x1 - 8, y0), (x0, y1 - 8), (x1 - 8, y1 - 8)):
            d.rectangle((ccx, ccy, ccx + 8, ccy + 8), fill=(224, 220, 206, 255), outline=(112, 110, 100, 255), width=1)
    img.alpha_composite(sh_lay.filter(ImageFilter.GaussianBlur(2)))
    img.alpha_composite(lay)
    print(f"[kunning-ground] 花池 {len(beds)} 处（{', '.join(PLANTER_NAMES)}）")


# 花圃草床贴地细节调色（2027-01-01 两宫补景轮）：粉 / 白 / 淡黄 / 淡紫小碎花点 + 粉白浅红落瓣。
_FLOWER_DOT_PAL = [(242, 170, 194), (250, 240, 236), (250, 232, 156), (204, 178, 230)]
_FLOWER_DOT_CORE = [(255, 236, 244), (255, 252, 248), (255, 250, 214), (238, 226, 250)]
_PETAL_RING_PAL = [(236, 160, 178), (250, 230, 234), (226, 128, 140)]


def _flowerbed_components(grass: set[tuple[int, int]]) -> list[set[tuple[int, int]]]:
    """花圃 g 的 4 邻连通块（10 块花坛），确定性排序。"""
    comps: list[set[tuple[int, int]]] = []
    seen: set[tuple[int, int]] = set()
    for cell in sorted(grass):
        if cell in seen:
            continue
        comp = {cell}
        seen.add(cell)
        stack = [cell]
        while stack:
            cx, cy = stack.pop()
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nb = (cx + dx, cy + dy)
                if nb in grass and nb not in seen:
                    seen.add(nb)
                    comp.add(nb)
                    stack.append(nb)
        comps.append(comp)
    return comps


def _draw_flowerbed_details(img: Image.Image, ctx: dict[str, Any]) -> None:
    """花圃草床贴地细节（每 g 格 2–4 处）+ 10 块花坛外沿紧邻铺地格落瓣（每坛 6–12 片）。

    只画像素装饰、不改碰撞 / 地表码 / 立物；在 paint_ground 的地面层之后、墙/屋面/投影之前调用。
    随机全部来自 `A.rng_for(SEED, 501, c, r)`（草床）与 `A.rng_for(SEED, 502, bedIndex)`（外沿落瓣），可复现。
    """
    A = ctx["A"]
    P = ctx["P"]
    S = int(ctx["S"])
    COLS, ROWS = int(ctx["COLS"]), int(ctx["ROWS"])
    terrain = ctx["terrain"]
    grass: set[tuple[int, int]] = set(ctx.get("grass_cells") or ())
    if not grass:
        grass = {(c, r) for r in range(ROWS) for c in range(COLS) if terrain[r][c] == "g"}
    if not grass:
        return
    lay = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(lay, "RGBA")
    # 1) 每格 2–4 处贴地细节：小碎花点（直径 2–4 源 px）/ 苔绿斑 / 细叶 / 落瓣，克制不抢立物立绘。
    for (c, r) in sorted(grass):
        rng = A.rng_for(SEED, 501, c, r)
        x0, y0 = c * S, r * S
        n = 2 + rng.randrange(3)
        for _ in range(n):
            kind = rng.choice(("dot", "dot", "moss", "leaf", "petal"))
            px = x0 + rng.randrange(6, S - 5)
            py = y0 + rng.randrange(7, S - 5)
            if kind == "dot":
                ci = rng.randrange(len(_FLOWER_DOT_PAL))
                rad = rng.choice((1.2, 1.5, 1.8, 2.0))
                d.ellipse((px - rad, py - rad, px + rad, py + rad),
                          fill=_rgba(_FLOWER_DOT_PAL[ci], rng.randrange(200, 240)))
                d.ellipse((px - rad * 0.42, py - rad * 0.42, px + rad * 0.42, py + rad * 0.42),
                          fill=_rgba(_FLOWER_DOT_CORE[ci], 225))
                if rng.random() < 0.35:
                    d.ellipse((px + rad + 1.2, py - 1.2, px + rad + 2.6, py + 0.2),
                              fill=_rgba(_FLOWER_DOT_PAL[ci], 200))
            elif kind == "moss":
                rx, ry = rng.randrange(3, 6), rng.randrange(2, 4)
                d.ellipse((px - rx, py - ry, px + rx, py + ry),
                          fill=_rgba(rng.choice((P["moss"], P["moss_light"])), rng.randrange(62, 104)))
                rx2, ry2 = rng.randrange(1, 3), rng.randrange(1, 2)
                d.ellipse((px - rx2 + 2, py - ry2, px + rx2 + 2, py + ry2),
                          fill=_rgba(P["moss"], rng.randrange(70, 110)))
            elif kind == "leaf":
                col = _rgba(rng.choice((P["grass_light"], P["moss_light"])), rng.randrange(130, 184))
                for _k in range(2):
                    bx = px + rng.randrange(-2, 3)
                    by = py + rng.randrange(-1, 2)
                    ln = rng.randrange(4, 8)
                    dx = rng.randrange(-3, 4)
                    d.line((bx, by, bx + dx, by - ln), fill=col, width=1)
            else:  # petal：落瓣（粉 / 白 / 浅红 / 粉白）
                col = rng.choice((P["blossom"], P["blossom_light"], P["blossom_white"], P["peony_light"]))
                rx, ry = rng.uniform(2.0, 3.6), rng.uniform(1.1, 1.9)
                d.ellipse((px - rx, py - ry, px + rx, py + ry), fill=_rgba(col, rng.randrange(160, 210)))
                d.ellipse((px - rx * 0.45, py - ry * 0.55, px - rx * 0.05, py - ry * 0.05), fill=(255, 246, 242, 150))
    # 2) 10 块花坛外沿紧邻铺地格落瓣：每坛 6–12 片，粉 / 白 / 浅红低 alpha。
    comps = _flowerbed_components(grass)
    for bi, comp in enumerate(comps):
        ring: set[tuple[int, int]] = set()
        for (c, r) in comp:
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nc, nr = c + dx, r + dy
                if not (0 <= nc < COLS and 0 <= nr < ROWS) or (nc, nr) in grass:
                    continue
                if terrain[nr][nc] not in ("o", "s", "m", "t", "b"):
                    continue
                ring.add((nc, nr))
        if not ring:
            continue
        ring_sorted = sorted(ring)
        rng = A.rng_for(SEED, 502, bi)
        for _ in range(rng.randrange(6, 13)):
            c, r = ring_sorted[rng.randrange(len(ring_sorted))]
            px = c * S + rng.uniform(6, S - 6)
            py = r * S + rng.uniform(6, S - 6)
            rx = rng.uniform(2.0, 3.4)
            ry = rx * rng.uniform(0.48, 0.72)
            d.ellipse((px - rx, py - ry, px + rx, py + ry),
                      fill=_rgba(rng.choice(_PETAL_RING_PAL), rng.randrange(112, 168)))
            d.ellipse((px - rx * 0.35, py - ry * 0.5, px + rx * 0.1, py), fill=(255, 246, 244, 110))
    img.alpha_composite(lay)
    print(f"[kunning-ground] 花圃草床细节：{len(grass)} 格 × 2–4 处碎花/苔点/细叶/落瓣 + {len(comps)} 坛外沿铺地落瓣每坛 6–12 片")


# ------------------------------------------------------------------ 水面
def _water_bbox(water: set[tuple[int, int]], S: int) -> tuple[int, int, int, int]:
    wc0 = min(c for c, _ in water)
    wc1 = max(c for c, _ in water)
    wr0 = min(r for _, r in water)
    wr1 = max(r for _, r in water)
    return wc0 * S, wr0 * S, (wc1 + 1) * S, (wr1 + 1) * S


def _water_mask(water: set[tuple[int, int]], S: int, box: tuple[int, int, int, int]) -> Image.Image:
    """水面格像素掩码（L，255=水），坐标系 = box 左上角。"""
    x0, y0, x1, y1 = box
    m = Image.new("L", (x1 - x0, y1 - y0), 0)
    d = ImageDraw.Draw(m)
    for (c, r) in water:
        d.rectangle((c * S - x0, r * S - y0, (c + 1) * S - x0 - 1, (r + 1) * S - y0 - 1), fill=255)
    return m


def _bank_reflection(img: Image.Image, ctx: dict[str, Any], *, walls_only: bool) -> int:
    """静态倒影：把水格北岸上方已画好的像素垂直翻转 + 模糊 + 水波横移 + 低 alpha 叠进水面。

    walls_only=False 取全部已画像素（paint_water 时 = 压顶石 / 台基 / 御路）；
    walls_only=True 只取墙格像素（paint_shadows 时墙与屋面已画好）。返回实际叠过的水格数。
    """
    S = int(ctx["S"])
    water = set(ctx["water"])
    walls = ctx["walls"]
    if not water:
        return 0
    box = _water_bbox(water, S)
    wmask = np.asarray(_water_mask(water, S, box)) > 0
    wmean = np.asarray(img.crop(box).convert("RGB"), np.float32)[wmask].mean(axis=0)
    xs = np.arange(S)
    done = 0
    for (c, r) in sorted(water):
        if (c, r - 1) in water:
            continue
        y_top = r * S
        if y_top - REFL_H < 0 or y_top + REFL_H > img.height:
            continue
        src = np.asarray(img.crop((c * S, y_top - REFL_H, (c + 1) * S, y_top)).convert("RGB"), np.float32)[::-1]
        alpha = REFL_ALPHA * (1.0 - (np.arange(REFL_H, dtype=np.float32) + 0.5) / REFL_H) ** 1.2
        if walls_only:
            ok = np.array([(c, (y_top - 1 - yy) // S) in walls for yy in range(REFL_H)], bool)
            if not ok.any():
                continue
            alpha = alpha * ok
        refl = np.asarray(Image.fromarray(src.astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.6)), np.float32)
        refl = refl * 0.62 + wmean * 0.38      # 往水色收一收，避免白石岸直接倒成一条白水
        # 水波横移：位移只跟全局坐标有关，跨格连续
        gy = (y_top + np.arange(REFL_H, dtype=np.float32))[:, None]
        gx = (c * S + xs.astype(np.float32))[None, :]
        idx = np.clip(xs[None, :] + np.round(1.6 * np.sin(gy * 0.42 + gx * 0.09)).astype(np.int64), 0, S - 1)
        refl = np.take_along_axis(refl, idx[..., None].repeat(3, axis=2), axis=1)
        dst = np.asarray(img.crop((c * S, y_top, (c + 1) * S, y_top + REFL_H)).convert("RGB"), np.float32)
        dmask = np.zeros((REFL_H, S), bool)
        for yy in range(REFL_H):
            dmask[yy, :] = (c, r + yy // S) in water
        a = (alpha[:, None] * dmask)[..., None]
        out = dst * (1.0 - a) + refl * a
        img.paste(Image.fromarray(np.clip(out + 0.5, 0, 255).astype(np.uint8)).convert("RGBA"), (c * S, y_top))
        done += 1
    return done


def paint_water(img: Image.Image, ctx: dict[str, Any]) -> None:
    """莲池水面、岸线、岸影、池心加深、静态倒影（运行时波光 / 锦鲤 / 荷叶不动）。"""
    A = ctx["A"]
    S = int(ctx["S"])
    water = set(ctx["water"])
    terrain = ctx["terrain"]
    if not water:
        return None
    wc0 = min(c for c, _ in water)
    wc1 = max(c for c, _ in water)
    wr0 = min(r for _, r in water)
    wr1 = max(r for _, r in water)
    # 1) 2026-12-30 原画法打底（保持原种子 29 与 origin 规则：水面外接矩形外扩 3 格）
    x0, y0, x1, y1 = (wc0 - 3) * S, (wr0 - 3) * S, (wc1 + 4) * S, (wr1 + 4) * S
    x0, y0 = max(0, x0), max(0, y0)
    x1, y1 = min(img.width, x1), min(img.height, y1)
    sub = Image.new("RGBA", (x1 - x0, y1 - y0), (0, 0, 0, 0))
    A.draw_water_region(sub, water, S, origin=(-x0, -y0), seed=29)
    A.draw_bank_edges(sub, water, S, origin=(-x0, -y0), seed=29)
    img.alpha_composite(sub, (x0, y0))

    # 2) 岸影 / 池心加深 / 御桥桥影（只落在水格像素上）
    box = _water_bbox(water, S)
    bw, bh = box[2] - box[0], box[3] - box[1]
    wm = _water_mask(water, S, box)
    wmask = np.asarray(wm) > 0

    def bank(side: str, depth: int, pad: int, blur: float) -> np.ndarray:
        """某一条岸线内侧的软边带（pad 往岸上多画一截，模糊后贴岸处最暗）。"""
        lay = Image.new("L", (bw, bh), 0)
        dd = ImageDraw.Draw(lay)
        for (c, r) in water:
            nb = {"n": (c, r - 1), "w": (c - 1, r), "s": (c, r + 1), "e": (c + 1, r)}[side]
            if nb in water:
                continue
            x, y = c * S - box[0], r * S - box[1]
            if side == "n":
                dd.rectangle((x, y - pad, x + S - 1, y + depth - 1), fill=255)
            elif side == "w":
                dd.rectangle((x - pad, y, x + depth - 1, y + S - 1), fill=255)
            elif side == "s":
                dd.rectangle((x, y + S - depth, x + S - 1, y + S - 1 + pad), fill=255)
            else:
                dd.rectangle((x + S - depth, y, x + S - 1 + pad, y + S - 1), fill=255)
        return np.asarray(lay.filter(ImageFilter.GaussianBlur(blur)), np.float32) / 255.0

    # 光从左上：北岸 / 西岸压在水面上（重），南岸 / 东岸只有一圈很轻的湿影
    amt = np.maximum.reduce([
        bank("n", 18, 8, 5) * 0.24,
        bank("w", 16, 8, 5) * 0.24,
        bank("s", 7, 8, 4) * 0.12,
        bank("e", 7, 8, 4) * 0.12,
    ])
    # 御桥桥影：桥面比水面高，影落右下 → 桥东侧水面一条软影
    bridge = {(c, r) for r in range(len(terrain)) for c in range(len(terrain[0])) if terrain[r][c] == "b"}
    blay = Image.new("L", (bw, bh), 0)
    bd = ImageDraw.Draw(blay)
    for (c, r) in water:
        if (c - 1, r) in bridge:
            x, y = c * S - box[0], r * S - box[1]
            bd.rectangle((x - 8, y, x + 11, y + S - 1), fill=255)
    amt = np.maximum(amt, np.asarray(blay.filter(ImageFilter.GaussianBlur(3)), np.float32) / 255.0 * 0.22)
    amt = amt * wmask

    region = np.asarray(img.crop(box), np.float32)
    rgb = region[..., :3] * (1.0 - amt)[..., None]
    # 池心加深：往深玉青收（不是深蓝黑），边缘不动
    interior = np.asarray(wm.filter(ImageFilter.GaussianBlur(30)), np.float32) / 255.0
    k = np.clip((interior - 0.62) / 0.38, 0.0, 1.0) * wmask
    a = (0.12 * k)[..., None]
    rgb = rgb * (1.0 - 0.86 * a) * (1.0 - a) + np.array([16.0, 60.0, 68.0], np.float32) * a
    region[..., :3] = rgb
    img.paste(Image.fromarray(np.clip(region + 0.5, 0, 255).astype(np.uint8)), (box[0], box[1]))

    # 3) 静态倒影（岸上已画好的像素；墙/屋面像素的倒影在 paint_shadows 里补）
    n_refl = _bank_reflection(img, ctx, walls_only=False)
    print(f"[kunning-ground] 水面 {len(water)} 格：岸影 + 池心加深 + 桥影 + 倒影（{n_refl} 个北岸水格）")
    return None


# ------------------------------------------------------------------ 全局建筑投影
def _shadow_amount(ctx: dict[str, Any], size: tuple[int, int]) -> tuple[np.ndarray, np.ndarray]:
    """投影强度场（0..1，1 = 完全压暗）与接收掩码。单独拆出来是为了验收脚本能直接量封顶数字。"""
    S = int(ctx["S"])
    COLS, ROWS = int(ctx["COLS"]), int(ctx["ROWS"])
    rows = ctx["rows"]
    walls = ctx["walls"]
    water = ctx["water"]
    Wd, Hd = size
    amount = np.zeros((Hd, Wd), np.float32)
    kx = 0.75          # 光向：每往下 1px 同时往右 0.75px

    def cast(cells: set[tuple[int, int]], reach: int, strength: float) -> np.ndarray | None:
        """一档高度的投影：caster 格沿光向扫出 reach 源 px 的软影。
        强度曲线 1 - t²：墙脚最暗、中段保持（读得出高度），只在远端 20% 淡出成软边。"""
        if not cells:
            return None
        m_im = Image.new("L", (Wd, Hd), 0)
        md = ImageDraw.Draw(m_im)
        for (c, r) in cells:
            md.rectangle((c * S, r * S, (c + 1) * S - 1, (r + 1) * S - 1), fill=255)
        m = np.asarray(m_im) > 0
        # 朝右下预扩 2px：保证模糊后墙脚处仍是全强度（只往右下扩，不会漏到受光面的左上地面）
        m[2:, 2:] |= m[:-2, :-2]
        out = np.zeros((Hd, Wd), np.float32)
        n = int(math.ceil(reach))
        for i in range(n + 1):
            dy, dx = i, int(round(i * kx))
            v = strength * (1.0 - (i / (n + 1)) ** 2)
            sh = np.zeros_like(m)
            sh[dy:, dx:] = m[:Hd - dy, :Wd - dx]
            np.maximum(out, sh * v, out=out)
        return out

    # 三档高度：正殿屋檐 22 源 px（44 设计 px）/ 配殿屋面 18 源 px（36）/ 宫墙与火巷 10 源 px（20）
    for cells, reach, strength in (
        (set(ctx["main_hall_cells"]), 22, 0.36),
        (set(ctx["roof_block_cells"]), 18, 0.32),
        (set(ctx["lane_cells"]) | set(ctx["courtyard_walls"]), 10, 0.28),
    ):
        f = cast(cells, reach, strength)
        if f is not None:
            np.maximum(amount, f, out=amount)

    # 树冠柔影（立物本体不画，只在地面留一块低 alpha 的影 → 读得出树冠有高度）
    tree = Image.new("L", (Wd, Hd), 0)
    td = ImageDraw.Draw(tree)
    for p in ctx["props"]:
        if p["name"] not in ("tree-bloom", "tree-bare"):
            continue
        c, r = p["at"]
        w_src, h_src = p["w"] / 2.0, p["h"] / 2.0
        cx = (c + 0.5) * S + 0.24 * h_src
        cy = (r + 1) * S + 0.26 * h_src
        rx, ry = 0.38 * w_src, 0.24 * w_src
        td.ellipse((cx - rx, cy - ry, cx + rx, cy + ry), fill=255 if p["name"] == "tree-bloom" else 150)
    amount = np.maximum(amount, np.asarray(tree.filter(ImageFilter.GaussianBlur(10)), np.float32) / 255.0 * 0.20)

    # 软边
    amount = np.asarray(Image.fromarray(np.clip(amount * 255.0 + 0.5, 0, 255).astype(np.uint8)).filter(
        ImageFilter.GaussianBlur(2)), np.float32) / 255.0

    # 回廊靠墙一缘 9 源 px 淡出（见 GALLERY_BAND_COLS）
    terrain = ctx["terrain"]
    xs = np.arange(S, dtype=np.float32)
    for r in range(ROWS):
        for c, side in GALLERY_BAND_COLS:
            if terrain[r][c] != "m":
                continue
            dist = xs if side == "w" else (S - 1 - xs)
            ramp = np.clip((dist - GALLERY_BAND_W) / GALLERY_BAND_FADE, 0.0, 1.0)
            amount[r * S:(r + 1) * S, c * S:(c + 1) * S] *= ramp[None, :]
    # 外门门楼檐 / 门楣
    lc0, lr0, lc1, lr1, ly0, ly1 = OUTER_GATE_LINTEL
    amount[lr0 * S + ly0:lr0 * S + ly1, lc0 * S:(lc1 + 1) * S] = 0.0

    # 接收掩码与封顶：只落非墙格；室内 / 门洞前室不接收；门洞门槛 ≤30%；水面 ≤22%
    recv = np.zeros((Hd, Wd), bool)
    cap = np.ones((Hd, Wd), np.float32)
    gates = {tuple(x) for g in ctx["gates"].values() for x in g}
    indoor = {(c, r) for r in range(ROWS) for c in range(COLS) if rows[r][c] == "~"}
    for (c0, r0, c1, r1) in NO_SHADOW_RECTS:
        indoor.update((c, r) for r in range(r0, r1 + 1) for c in range(c0, c1 + 1))
    for r in range(ROWS):
        for c in range(COLS):
            if (c, r) in walls or (c, r) in indoor:
                continue
            sl = (slice(r * S, (r + 1) * S), slice(c * S, (c + 1) * S))
            recv[sl] = True
            if (c, r) in water:
                cap[sl] = 0.22
            elif (c, r) in gates:
                cap[sl] = 0.30
    amount = np.minimum(amount, cap) * recv
    return amount, recv


def paint_shadows(img: Image.Image, ctx: dict[str, Any]) -> None:
    """全局建筑投影（光从左上 → 影落右下），只落在非墙格；中性灰系数正片叠底，只压暗不改色相。"""
    # 墙/屋面像素的静态倒影（此时第 5 步已画完；当前布局北岸 2.3 格内没有墙格，实际为空操作）
    n_wall_refl = _bank_reflection(img, ctx, walls_only=True)
    amount, recv = _shadow_amount(ctx, img.size)
    arr = np.asarray(img, np.float32)
    arr[..., :3] *= (1.0 - amount)[..., None]
    img.paste(Image.fromarray(np.clip(arr + 0.5, 0, 255).astype(np.uint8)))
    covered = float((amount > 0.02).sum()) / float(recv.sum())
    print(f"[kunning-ground] 投影：可接收格 {covered * 100:.1f}% 像素有影，最深压暗 {float(amount.max()) * 100:.1f}%，"
          f"平均压暗 {float(amount[recv].mean()) * 100:.1f}%（仅可接收的非墙格）；墙/屋面倒影 {n_wall_refl} 格")
    return None
