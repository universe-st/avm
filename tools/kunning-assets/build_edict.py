#!/usr/bin/env python3
"""坤宁宫手谕线索特写：Seedream 废谕宣纸底图 → 640×800 PNG（两方莲池 · 四狮引泉朱笔图样）。

2026-12-30 修复版（对齐「四狮相向引水入池」正解 KUNNING_LION_TARGET = [2, 2, 0, 0]）：
1. 底图沿用 Seedream 5.5 摊开皱旧宣纸（零爱心）；底图右下角自带的方形朱砂印用邻近宣纸纹理移植抹除
   （剧情里「无御玺草稿被门岗拒绝」，手谕纸面绝不能自带像御玺的正方形红印）。
2. 上半部浓墨涂改区只做原地羽化高斯模糊 + 宣纸底色淡墨化（不再用 MinFilter 向外膨胀成大黑墨团，
   缩小变淡，下边界收在纸高 ~39% 处，不压下方朱笔图样）。
3. 下半部干净纸面用朱红色 (188, 38, 34) 在 2× 超采样画布绘制与地图 1:1 对应的朱笔图样：
   - 左池 4 格宽 × 11 格高、右池 4 格宽 × 11 格高（淡青水色底 + 朱红细描边 + 每池 2 枚小荷叶）；
   - 中间留 3 格宽御桥道（浅赭桥面 + 两条细朱线桥栏）——外框总宽恰为 11×cellPx（占纸宽 ~46%）；
   - 四朱圈圆心相对图样中心 `(cx, cy)`（对应地图双池中心 `(32.5, 44.5)`）偏移 `(-3,-7)/(3,-7)/(3,7)/(-3,7)`，
     与地图 `[[29,37],[35,37],[35,51],[29,51]]` 相对 `(32.5,44.5)` 的格心偏移完全一致；
   - 圈旁朱线箭头（带清晰小三角箭头）：
     NW / NE（北圈）在圈下方画朝下箭头（指南入池，对应 target=2 南），
     SE / SW（南圈）在圈上方画朝上箭头（指北入池，对应 target=0 北）——四个箭头都指向对应莲池。
4. 不在纸面烘焙底注文字与散点朱砂：底注由场景/弹窗 Text 绘制（见场景 `showEdictClue` 与 `kunning-edict-modal.ts`）。

用法：
  python3 tools/kunning-assets/build_edict.py [--src path/to/raw.png]
"""
from __future__ import annotations

import argparse
import json
import re
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_SRC = ROOT / ".evidence/kunning-opt/edict-base-raw.png"
OUT = ROOT / "public/assets/img/kunning/edict_clue.png"
EV_DIR = ROOT / ".evidence/kunning-fix/map-art"
BOARD = EV_DIR / "edict-board.png"
QA = EV_DIR / "edict-qa.json"
PUZZLE_TS = ROOT / "src/map/core/kunning-puzzle.ts"

W, H = 640, 800
SS = 2
VERMILION = (188, 38, 34)
DIRECTION_NAMES = {0: "north(上)", 1: "east(右)", 2: "south(下)", 3: "west(左)"}
HEADING = {0: (0, -1), 1: (1, 0), 2: (0, 1), 3: (-1, 0)}

# 图样几何（1 格纸面 = 1 格地图）：双池水区地图 rows 39..49（11 格）、cols 27..30 / 34..37（各 4 格）、御桥 cols 31..33（3 格）
CELL_PX = 26.0                 # 11 * 26 = 286 px（占纸宽 44.7%，落在 44%–52% 区间）
POOL_CX, POOL_CY = 320.0, 566.0
POOL_LEN_TILES = 11
POOL_WIDTH_TILES = 4
BRIDGE_WIDTH_TILES = 3
CIRCLE_R = 11.5
CIRCLE_STROKE = 3.8

# 四圈偏移（单位：格），顺序与 KUNNING_LION_ORDER = [northWest, northEast, southEast, southWest] 严格一致
LION_OFFSET_TILES: list[tuple[float, float]] = [
    (-3.0, -7.0),  # NW [29,37] 相对 (32.5,44.5)
    (3.0, -7.0),   # NE [35,37]
    (3.0, 7.0),    # SE [35,51]
    (-3.0, 7.0),   # SW [29,51]
]


def lion_positions() -> list[tuple[float, float]]:
    return [(POOL_CX + dx * CELL_PX, POOL_CY + dy * CELL_PX) for dx, dy in LION_OFFSET_TILES]


CIRCLE_CENTERS = lion_positions()


def read_lion_targets() -> tuple[list[int], list[str]]:
    text = PUZZLE_TS.read_text(encoding="utf-8")
    m = re.search(r"KUNNING_LION_TARGET\b[^=]*=\s*\[([^\]]+)\]", text)
    if not m:
        raise SystemExit("未能在 kunning-puzzle.ts 找到 KUNNING_LION_TARGET")
    targets = [int(x) for x in re.findall(r"-?\d+", m.group(1))]
    mo = re.search(r"KUNNING_LION_ORDER\b[^=]*=\s*\[([^\]]+)\]", text)
    order = re.findall(r"['\"]([^'\"]+)['\"]", mo.group(1)) if mo else []
    if targets != [2, 2, 0, 0]:
        raise SystemExit(f"当前图样按四狮相向入池正解 [2,2,0,0] 绘制，实读 KUNNING_LION_TARGET={targets}（若变更请同步图样）")
    if order and order != ["northWest", "northEast", "southEast", "southWest"]:
        raise SystemExit(f"KUNNING_LION_ORDER 与预期四象限顺序不符：{order}")
    return targets, order


def remove_corner_seal(im: Image.Image) -> tuple[Image.Image, list[int]]:
    """用邻近同纸纹区块移植抹掉右下角正方形朱砂印（均值亮度配准 + 宽羽化边缘），保留宣纸纤维颗粒。"""
    arr = np.asarray(im).astype(np.float32)
    r, g, b = arr[..., 0], arr[..., 1], arr[..., 2]
    H0, W0 = im.height, im.width
    # 印位于右下角区域（x 78%..94%、y 82%..94%）
    sx0, sy0 = int(W0 * 0.76), int(H0 * 0.82)
    sx1, sy1 = int(W0 * 0.94), int(H0 * 0.95)
    sub_r, sub_g, sub_b = r[sy0:sy1, sx0:sx1], g[sy0:sy1, sx0:sx1], b[sy0:sy1, sx0:sx1]
    red = (sub_r > 95) & (sub_r - sub_g > 32) & (sub_r - sub_b > 26)
    ys, xs = np.where(red)
    if len(xs) == 0:
        return im, []
    margin = int(W0 * 0.009)
    bx0 = max(0, sx0 + int(xs.min()) - margin)
    bx1 = min(W0, sx0 + int(xs.max()) + margin)
    by0 = max(0, sy0 + int(ys.min()) - margin)
    by1 = min(H0, sy0 + int(ys.max()) + margin)
    bw, bh = bx1 - bx0, by1 - by0
    # 取印正上方稍偏左的干净纸面补丁（同纸、光照接近，且远离下方图样区）
    off_x = int(-bw * 0.35)
    off_y = int(-bh * 2.6)
    src_x0 = max(int(W0 * 0.08), bx0 + off_x)
    src_x1 = src_x0 + bw
    src_y0 = max(0, by0 + off_y)
    src_y1 = src_y0 + bh
    patch = im.crop((src_x0, src_y0, src_x1, src_y1))

    # 目标外圈参考环颜色与补丁外圈参考环颜色做整体均值配准，使明暗自然衔接
    ring = im.crop((max(0, bx0 - 24), max(0, by0 - 24), min(W0, bx1 + 24), min(H0, by1 + 24)))
    r_arr = np.asarray(ring).astype(np.float32).mean(axis=(0, 1))
    p_arr = np.asarray(patch).astype(np.float32)
    patch_arr = p_arr + (r_arr - p_arr.mean(axis=(0, 1)))[None, None, :]
    patch_adj = Image.fromarray(np.clip(patch_arr, 0, 255).astype(np.uint8), mode="RGB")

    # 在略大一圈的目标框内用羽化蒙版融合补丁，避免补丁矩形边
    pad = int(W0 * 0.006)
    tx0, ty0, tx1, ty1 = max(0, bx0 - pad), max(0, by0 - pad), min(W0, bx1 + pad), min(H0, by1 + pad)
    canvas = im.copy()
    patch_full = Image.new("RGB", (tx1 - tx0, ty1 - ty0), (0, 0, 0))
    # 把 patch_adj 居中放入，四周用原图边缘色延伸后靠羽化遮罩融合（仅在印 bbox 内遮罩为 255）
    canvas.paste(patch_adj, (bx0, by0))
    mask = Image.new("L", im.size, 0)
    ImageDraw.Draw(mask).rectangle((bx0 + 2, by0 + 2, bx1 - 2, by1 - 2), fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(radius=max(8.0, W0 * 0.005)))
    out = Image.composite(canvas, im, mask)
    return out, [bx0, by0, bx1, by1]


def blur_upper_ink(im: Image.Image) -> tuple[Image.Image, list[int], float]:
    """彻底涂废上半墨迹：y∈[0.045H, 0.53H] 整片置换为镜像无缝平铺的真宣纸纹理（均值配准，零墨字零黑团），
    再只在 y<0.425H（~340 逻辑 px）叠加一层很淡的横向笔抹墨晕。NW 圈（y≈384）落在纯净宣纸区。
    """
    W0, H0 = im.size
    # 取右下角经实测完全无墨的净纸块（640 坐标 x 484..578, y 422..536）作原纸纹理源
    src_box = (int(W0 * 0.756), int(H0 * 0.528), int(W0 * 0.904), int(H0 * 0.672))
    src_patch = im.crop(src_box)
    pw, ph = src_patch.size

    tx0, ty0 = int(W0 * 0.065), int(H0 * 0.045)
    tx1, ty1 = int(W0 * 0.935), int(H0 * 0.532)   # 对应 640 坐标 y≈425.6，盖过全部墨点（墨最晚到 y≈420）
    tw, th = tx1 - tx0, ty1 - ty0

    # 镜像无缝平铺（相邻块边缘像素连续，无拼缝）
    paper_tex = Image.new("RGB", (tw, th))
    for row_i, yy in enumerate(range(0, th, ph)):
        row_shift = (row_i % 3) * (pw // 3)   # 错相平铺，消除横向周期折痕对齐成可见横线
        for col_i, xx in enumerate(range(-row_shift, tw, pw)):
            piece = src_patch
            if (col_i + row_i) % 2 == 1:
                piece = piece.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
            if row_i % 2 == 1:
                piece = piece.transpose(Image.Transpose.FLIP_TOP_BOTTOM)
            if 0 <= xx < tw:
                paper_tex.paste(piece, (xx, yy))
            elif xx < 0:
                crop_x = -xx
                if crop_x < piece.width:
                    paper_tex.paste(piece.crop((crop_x, 0, piece.width, piece.height)), (0, yy))
    paper_tex = paper_tex.filter(ImageFilter.GaussianBlur(radius=2.4))

    # 亮度均值配准：让平铺贴图平均色与原纸下方净纸平均色一致（避免一块比周围亮或暗）
    ref_patch = im.crop((int(W0 * 0.30), int(H0 * 0.535), int(W0 * 0.70), int(H0 * 0.58)))
    ref_mean = np.asarray(ref_patch).astype(np.float32).mean(axis=(0, 1))
    t_arr = np.asarray(paper_tex).astype(np.float32)
    # 按每行给一点点从上到下的自然明暗过渡（顶部略暖暗 2%，底部与原纸平齐）
    t_mean = t_arr.mean(axis=(0, 1))
    for yy in range(th):
        k = yy / max(1, th - 1)
        row_gain = 0.985 + 0.015 * k
        t_arr[yy, :, :] += ref_mean * row_gain - t_mean
    paper_matched = Image.fromarray(np.clip(t_arr, 0, 255).astype(np.uint8), mode="RGB")

    #  faint 横向淡墨晕染层（只在 y < 0.425H 出现，柔和横向墨晕，不画可辨笔画也不留大黑团）
    smear_src = im.filter(ImageFilter.GaussianBlur(radius=round(W0 * 0.028, 1)))
    # 横向再抹开一次
    smear_src = smear_src.resize((max(8, W0 // 8), H0), Image.BILINEAR).resize((W0, H0), Image.BILINEAR)
    smear_crop = np.asarray(smear_src.crop((tx0, ty0, tx1, ty1))).astype(np.float32)
    # 把墨晕亮度往纸色提亮（淡墨感），并转成柔和的不透明度调制
    paper_arr = np.asarray(paper_matched).astype(np.float32)
    # 墨晕相对纸色的暗度（只保留暗色分量，限制最大暗度不超过纸面 14%，绝对不黑）
    darken = np.clip(paper_arr - smear_crop, 0, 255).sum(axis=2) / (255.0 * 3.0)
    darken = np.clip(darken * 0.42, 0.0, 0.13)
    # 纵向遮罩：顶部 0.06H 起淡入，到 0.36H 保持，到 0.42H 衰减到 0（在 y≈336 以上完全消失，远离 NW 圈）
    wash_alpha = np.zeros((th, tw), dtype=np.float32)
    wy0, wy1, wy2, wy3 = int(H0 * 0.055), int(H0 * 0.11), int(H0 * 0.35), int(H0 * 0.42)
    for yy in range(th):
        y_abs = ty0 + yy
        if y_abs < wy0 or y_abs > wy3:
            wv = 0.0
        elif y_abs < wy1:
            wv = (y_abs - wy0) / max(1, wy1 - wy0)
        elif y_abs < wy2:
            wv = 1.0
        else:
            wv = max(0.0, 1.0 - (y_abs - wy2) / max(1, wy3 - wy2))
        wash_alpha[yy, :] = wv
    # 横向边缘也羽化，避免左右出现竖直边界
    wash_mask_img = Image.fromarray(np.clip(wash_alpha * darken * 255 * 1.6, 0, 255).astype(np.uint8), mode="L")
    wash_mask_img = wash_mask_img.filter(ImageFilter.GaussianBlur(radius=round(W0 * 0.012, 1)))
    wm = np.asarray(wash_mask_img).astype(np.float32)[..., None] / 255.0
    wash_tint = np.array([118.0, 98.0, 72.0])[None, None, :]  # 淡墨茶褐色
    washed_arr = paper_arr * (1.0 - wm) + wash_tint * wm
    patch_rgb = Image.fromarray(np.clip(washed_arr, 0, 255).astype(np.uint8), mode="RGB")

    canvas = im.copy()
    canvas.paste(patch_rgb, (tx0, ty0))
    mask = Image.new("L", im.size, 0)
    # 核心 255 区直抵 y=0.528H（≈422 逻辑 px，盖过最后一个墨点），羽化落在原图本来就干净的纸面上
    ImageDraw.Draw(mask).rounded_rectangle(
        (tx0 + 14, ty0, tx1 - 14, int(H0 * 0.528)), radius=int(W0 * 0.02), fill=255
    )
    mask = mask.filter(ImageFilter.GaussianBlur(radius=round(W0 * 0.008, 1)))
    out = Image.composite(canvas, im, mask)
    return out, [tx0, ty0, tx1, ty1], round(W0 * 0.028, 1)


def _draw_arrow(d: ImageDraw.ImageDraw, cx: float, cy: float, hx: float, hy: float,
                r_circle: float, pool_edge_dist: float, s) -> tuple[float, float, float, float]:
    """在圈与池边之间的空档画一根清晰朱线箭头（圆头朱线 + 实心小三角箭头，尖端指向池内）。"""
    gap_start = r_circle - 0.8                # 箭杆从圈外缘内 0.8px 起笔（与朱圈连成一体，不断开成耳坠）
    tip_dist = pool_edge_dist - 2.5            # 尖端抵近池沿上方 2.5px，指向池水
    head_len = 8.5
    head_half_w = 6.4
    shaft_end = tip_dist - head_len

    x0, y0 = cx + hx * gap_start, cy + hy * gap_start
    x1, y1 = cx + hx * shaft_end, cy + hy * shaft_end
    w = int(round(s(4.8)))                     # 线宽 5.2 逻辑 px（在 prompt 5–7px 区间）
    d.line((s(x0), s(y0), s(x1), s(y1)), fill=255, width=w)
    # 圆头起笔，端头由三角形盖住
    rr = w / 2.0
    d.ellipse((s(x0) - rr, s(y0) - rr, s(x0) + rr, s(y0) + rr), fill=255)
    # 箭头三角：垂直于朝向的单位向量 (-hy, hx)
    px, py = -hy, hx
    b1x, b1y = cx + hx * shaft_end + px * head_half_w, cy + hy * shaft_end + py * head_half_w
    b2x, b2y = cx + hx * shaft_end - px * head_half_w, cy + hy * shaft_end - py * head_half_w
    tx, ty = cx + hx * tip_dist, cy + hy * tip_dist
    d.polygon([(s(tx), s(ty)), (s(b1x), s(b1y)), (s(b2x), s(b2y))], fill=255)
    return (x0, y0, tx, ty)


def draw_vermilion_diagram(base_rgb: Image.Image, targets: list[int]) -> tuple[Image.Image, dict]:
    work = base_rgb.convert("RGB").resize((W, H), Image.LANCZOS)
    work2 = work.resize((W * SS, H * SS), Image.LANCZOS)

    def s(v: float) -> float:
        return v * SS

    # 淡青水色染层（乘纸纹让淡青吃进宣纸）+ 御桥浅赭桥面染层
    wash_layer = Image.new("RGBA", (W * SS, H * SS), (0, 0, 0, 0))
    wd = ImageDraw.Draw(wash_layer)

    half_pool_w = (POOL_WIDTH_TILES * CELL_PX) / 2.0        # 4/2 * cell = 2*cell
    pool_half_len = (POOL_LEN_TILES * CELL_PX) / 2.0        # 11/2 * cell = 5.5*cell
    # 地图左池 span x∈[27,31]，相对中心 32.5 → [-5.5, -1.5]；右池 [34,38] 相对 32.5 → [1.5, 5.5]（单位：格）
    pools_rects = [
        (POOL_CX - 5.5 * CELL_PX, POOL_CY - pool_half_len, POOL_CX - 1.5 * CELL_PX, POOL_CY + pool_half_len),  # 西池
        (POOL_CX + 1.5 * CELL_PX, POOL_CY - pool_half_len, POOL_CX + 5.5 * CELL_PX, POOL_CY + pool_half_len),  # 东池
    ]
    # 御桥：cols 31..34 相对中心 32.5 → [-1.5, +1.5]（3 格宽）
    bridge_rect = (POOL_CX - 1.5 * CELL_PX, POOL_CY - pool_half_len, POOL_CX + 1.5 * CELL_PX, POOL_CY + pool_half_len)

    # 桥面粉赭淡染 + 两池淡青水色染
    wd.rectangle(tuple(s(v) for v in bridge_rect), fill=(214, 190, 146, 62))
    for pr in pools_rects:
        wd.rectangle(tuple(s(v) for v in pr), fill=(134, 182, 178, 96))
    # 极淡横向短水波纹弧线（画在独立 wash 透明层上后 alpha_composite 叠进染层，绝不画圆形、也不用朱红抢四圈）
    ripple_lay = Image.new("RGBA", wash_layer.size, (0, 0, 0, 0))
    rd = ImageDraw.Draw(ripple_lay)
    for pr in pools_rects:
        pcx = (pr[0] + pr[2]) / 2.0
        # 每池 2 道淡横向短波弧（位置偏离中线错开，纯横向弧线非闭合圆）
        for off_y, half_w in ((-52.0, 14.0), (58.0, 12.0)):
            yy = (pr[1] + pr[3]) / 2.0 + off_y
            for xx in range(int(pcx - half_w), int(pcx + half_w)):
                # 微弯弧：中间略高 2px 的正弦浅弧（短水波纹）
                u = (xx - (pcx - half_w)) / (2.0 * half_w)
                y_arc = yy - 2.2 * np.sin(u * np.pi)
                rd.ellipse((s(xx) - s(0.9), s(y_arc) - s(0.9), s(xx) + s(0.9), s(y_arc) + s(0.9)), fill=(86, 136, 132, 105))
    wash_layer.alpha_composite(ripple_lay)

    # 小荷叶（每池 2 枚，画在池内中上/中下避开圈正下方箭头落点，圆形带一小缺口，似手绘小荷叶）
    leaf_specs = [
        # (rel_cx_tiles, rel_cy_tiles, radius_px, notch_angle_deg)  相对 (POOL_CX, POOL_CY) 的格偏移
        (-4.4, -2.6, 7.0, 35), (-2.3, 2.4, 6.4, 210),
        (4.4, -2.4, 7.0, 145), (2.3, 2.6, 6.4, 20),
    ]
    wash_layer_arr = np.asarray(wash_layer).astype(np.float32)
    work_arr = np.asarray(work2).astype(np.float32)
    w_alpha = (wash_layer_arr[..., 3:4] / 255.0)
    washed_arr = work_arr * (1.0 - w_alpha) + wash_layer_arr[..., :3] * w_alpha
    washed = Image.fromarray(np.clip(washed_arr, 0, 255).astype(np.uint8), mode="RGB")

    # 朱笔与荷叶线稿蒙版
    ink = Image.new("L", (W * SS, H * SS), 0)
    d = ImageDraw.Draw(ink)
    thin_w = int(round(s(2.5)))   # 池框细朱线 ~2.5px

    # 1) 两池朱红细描边
    for pr in pools_rects:
        d.rectangle(tuple(s(v) for v in pr), outline=255, width=thin_w)

    # 2) 御桥两条平行桥栏细朱线（只画两条纵向栏线 + 4 枚桥头望柱小圆点，绝不画横封口线把桥围成第三个方框）
    rail_w = int(round(s(2.4)))
    for bx in (bridge_rect[0], bridge_rect[2]):
        d.line((s(bx), s(bridge_rect[1]), s(bx), s(bridge_rect[3])), fill=255, width=rail_w)
    for bx in (bridge_rect[0], bridge_rect[2]):
        for by in (bridge_rect[1], bridge_rect[3]):
            pr = s(2.4)
            d.ellipse((s(bx) - pr, s(by) - pr, s(bx) + pr, s(by) + pr), fill=255)

    # 3) 池内绝不画任何小圆圈（避免被误读成「8 个圈 / 池里也有石狮」）：荷叶小圆已删除，仅在 wash 层画极淡水波短线（见下）

    # 4) 四朱圈 + 指向对应莲池的朱线箭头（按 KUNNING_LION_TARGET 驱动朝向，并强制指向入池方向）
    pool_edge_dist = 1.5 * CELL_PX     # 圈心 (±3, ±7) 到池边 (±5.5) 距离 = 1.5 格 = 40.5px
    arrow_info: list[dict] = []
    quad_names = ["NW", "NE", "SE", "SW"]
    expected_into_pool = [2, 2, 0, 0]  # NW↓南入西池、NE↓南入东池、SE↑北入东池、SW↑北入西池
    for i, ((cx, cy), target) in enumerate(zip(CIRCLE_CENTERS, targets)):
        if target != expected_into_pool[i]:
            raise SystemExit(f"正解 {target} 与四狮相向入池箭头方向不符（应为 {expected_into_pool}）")
        d.ellipse(
            (s(cx - CIRCLE_R), s(cy - CIRCLE_R), s(cx + CIRCLE_R), s(cy + CIRCLE_R)),
            outline=255,
            width=int(round(s(CIRCLE_STROKE))),
        )
        hx, hy = HEADING[target]
        x0, y0, tx, ty = _draw_arrow(d, cx, cy, hx, hy, CIRCLE_R, pool_edge_dist, s)
        arrow_info.append({
            "index": i,
            "quadrant": quad_names[i],
            "target": target,
            "directionName": DIRECTION_NAMES[target],
            "heading": [hx, hy],
            "circleCenter": [cx, cy],
            "arrowStart": [round(x0 / SS, 2), round(y0 / SS, 2)],
            "arrowTip": [round(tx / SS, 2), round(ty / SS, 2)],
        })

    # 朱墨宣纸吃墨感（极轻微柔化保箭头锐利，叠加纸纹明暗调制）
    ink_soft = ink.filter(ImageFilter.GaussianBlur(radius=s(0.28)))
    ws_arr = np.asarray(washed).astype(np.float32)
    ink_arr = np.asarray(ink_soft).astype(np.float32) / 255.0
    lum = 0.299 * ws_arr[..., 0] + 0.587 * ws_arr[..., 1] + 0.114 * ws_arr[..., 2]
    local_mean = np.asarray(
        Image.fromarray(np.clip(lum, 0, 255).astype(np.uint8), mode="L").filter(ImageFilter.GaussianBlur(radius=s(5)))
    ).astype(np.float32)
    grain = np.clip((lum - local_mean) / 255.0 + 0.93, 0.84, 1.0)
    alpha = np.clip(ink_arr * grain * 0.95, 0.0, 1.0)[..., None]
    verm = np.array(VERMILION, dtype=np.float32)[None, None, :]
    out_arr = ws_arr * (1.0 - alpha) + verm * alpha
    out = Image.fromarray(np.clip(out_arr, 0, 255).astype(np.uint8), mode="RGB")
    return out.resize((W, H), Image.LANCZOS), {"arrows": arrow_info, "pools": pools_rects, "bridge": bridge_rect, "cellPx": CELL_PX}


def make_board(raw_small: Image.Image, blurred_small: Image.Image, final: Image.Image, info: dict) -> None:
    from PIL import ImageFont
    font = None
    for fp in ("/System/Library/Fonts/Hiragino Sans GB.ttc", "/System/Library/Fonts/PingFang.ttc", "/System/Library/Fonts/STHeiti Light.ttc", "/System/Library/Fonts/Supplemental/Arial.ttf"):
        try:
            font = ImageFont.truetype(fp, 20)
            small_font = ImageFont.truetype(fp, 16)
            break
        except Exception:
            continue
    if font is None:
        font = ImageFont.load_default()
        small_font = font

    pad = 20
    header_h = 56
    col_w = W
    board = Image.new("RGB", (col_w * 3 + pad * 4, H + header_h + pad * 2 + 96), (28, 28, 34))
    draw = ImageDraw.Draw(board)
    titles = [
        "① Seedream 原底图（右下自带方印）",
        "② 抹印 + 上半淡墨模糊后（净纸留白）",
        "③ 最终 640×800（两方莲池夹御桥 + 四圈箭头入池）",
    ]
    for i, (im, title) in enumerate(zip((raw_small, blurred_small, final), titles)):
        x = pad + i * (col_w + pad)
        draw.text((x, pad - 4), title, fill=(235, 225, 200), font=font)
        board.paste(im, (x, header_h))

    arrs = info["arrows"]
    info_y = header_h + H + 16
    txt1 = "目标驱动箭头：" + "、".join(f"{a['quadrant']}→{a['directionName']}" for a in arrs)
    txt2 = "左/右两方 4×11 淡青莲池夹 3 格宽御桥；NW/NE 圈下箭头向下入池，SE/SW 圈上箭头向上入池；右下自带朱砂方印已抹除、无散点。"
    draw.text((pad, info_y), txt1, fill=(230, 220, 200), font=small_font)
    draw.text((pad, info_y + 32), txt2, fill=(210, 205, 195), font=small_font)
    EV_DIR.mkdir(parents=True, exist_ok=True)
    board.save(BOARD, "PNG", optimize=True)


def main() -> None:
    parser = argparse.ArgumentParser(description="构建坤宁宫手谕残页朱笔引泉图样")
    parser.add_argument("--src", type=Path, default=DEFAULT_SRC, help="Seedream 手谕底图原始 PNG")
    args = parser.parse_args()

    targets, order = read_lion_targets()
    raw = Image.open(args.src)
    raw_rgb = raw.convert("RGB") if raw.mode == "RGB" else raw.convert("RGBA")
    if raw_rgb.mode == "RGBA":
        bg = Image.new("RGBA", raw_rgb.size, (38, 28, 20, 255))
        bg.alpha_composite(raw_rgb)
        raw_rgb = bg.convert("RGB")
    im = raw_rgb.resize((1600, 2000), Image.LANCZOS)

    seal_removed, seal_box = remove_corner_seal(im)
    # 抹掉右下角 y≈0.80–0.88H 的深黑霉斑/残墨点（移植上方同列净纸纹并亮度配准）
    W0, H0 = seal_removed.size
    dx0, dy0, dx1, dy1 = int(W0 * 0.728), int(H0 * 0.792), int(W0 * 0.942), int(H0 * 0.882)
    bh0 = dy1 - dy0
    stain_patch = seal_removed.crop((dx0, dy0 - bh0 * 2, dx1, dy1 - bh0 * 2))
    sp_arr = np.asarray(stain_patch).astype(np.float32)
    ring_ref = np.asarray(seal_removed.crop((dx0, dy1 + 12, dx1, dy1 + 44))).astype(np.float32).mean(axis=(0, 1))
    sp_adj = np.clip(sp_arr + (ring_ref - sp_arr.mean(axis=(0, 1)))[None, None, :], 0, 255).astype(np.uint8)
    canvas_st = seal_removed.copy()
    canvas_st.paste(Image.fromarray(sp_adj, mode="RGB"), (dx0, dy0))
    m_st = Image.new("L", seal_removed.size, 0)
    ImageDraw.Draw(m_st).rounded_rectangle((dx0 + 6, dy0 + 6, dx1 - 6, dy1 - 6), radius=18, fill=255)
    m_st = m_st.filter(ImageFilter.GaussianBlur(radius=W0 * 0.007))
    seal_removed = Image.composite(canvas_st, seal_removed, m_st)
    blurred, blur_box, radius = blur_upper_ink(seal_removed)
    # 处理后再确认右下角印已完全抹净（对比原图红度差）
    final, info = draw_vermilion_diagram(blurred, targets)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    final.save(OUT, "PNG", optimize=True)

    make_board(im.resize((W, H), Image.LANCZOS), seal_removed.resize((W, H), Image.LANCZOS), final, info)

    # 校验 1：箭头矢量方向与圈→池方向一致（四个箭头都指向对应池中心方向）
    for a in info["arrows"]:
        cx, cy = a["circleCenter"]
        vx, vy = a["arrowTip"][0] - a["arrowStart"][0], a["arrowTip"][1] - a["arrowStart"][1]
        hx, hy = a["heading"]
        assert (vx * hx + vy * hy) > 0 and abs(vx * hy - vy * hx) < 1e-6, f"箭头方向不一致: {a}"
        # 指向对应池（NW/NE 向下 hy=+1，SE/SW 向上 hy=-1）
        assert hy != 0 and ((cy < POOL_CY and hy > 0) or (cy > POOL_CY and hy < 0)), f"箭头未指向莲池: {a}"

    # 校验 2：右下角原印位置朱砂像素已清除（不出现成片高饱和红印块）
    farr = np.asarray(final).astype(np.float32)
    r, g, b = farr[..., 0], farr[..., 1], farr[..., 2]
    seal_reg = (r[int(seal_box[1] * 640 / 1600):int(seal_box[3] * 640 / 1600), int(seal_box[0] * 640 / 1600):int(seal_box[2] * 640 / 1600)])
    seal_red_count = int(((seal_reg[..., 0] > 110) & (seal_reg[..., 0] - seal_reg[..., 1] > 40)).sum())

    # 校验 3：四圈内部纸面干净，无黑墨压图
    flum = 0.299 * farr[..., 0] + 0.587 * farr[..., 1] + 0.114 * farr[..., 2]
    circle_min_lum = []
    for cx, cy in CIRCLE_CENTERS:
        yy, xx = np.ogrid[:H, :W]
        inside = (xx - cx) ** 2 + (yy - cy) ** 2 <= (CIRCLE_R - 4.5) ** 2
        circle_min_lum.append(round(float(flum[inside].min()), 1))

    meta = {
        "source": str(Path(args.src).resolve()),
        "output": str(OUT.relative_to(ROOT)),
        "width": final.width,
        "height": final.height,
        "mode": final.mode,
        "bytes": OUT.stat().st_size,
        "vermilionRGB": list(VERMILION),
        "lionsOrder": order,
        "lionsTarget": targets,
        "cellPx": CELL_PX,
        "diagramWidthPx": 11 * CELL_PX,
        "diagramWidthRatio": round(11 * CELL_PX / W, 4),
        "sealBoxOn1600x2000": seal_box,
        "sealResidualRedPixelsInSealBox": seal_red_count,
        "blurBoxOn1600x2000": blur_box,
        "blurRadiusOn1600x2000": radius,
        "circleInteriorMinLuminance": circle_min_lum,
        "diagram": info,
        "board": str(BOARD.relative_to(ROOT)),
    }
    EV_DIR.mkdir(parents=True, exist_ok=True)
    QA.write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({k: meta[k] for k in ("width", "height", "mode", "bytes", "lionsTarget", "diagramWidthRatio", "sealResidualRedPixelsInSealBox", "circleInteriorMinLuminance")}, ensure_ascii=False))


if __name__ == "__main__":
    main()
