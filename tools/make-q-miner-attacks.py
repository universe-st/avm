#!/usr/bin/env python3
"""Q 版三头身矿工（清除 / 巡逻）程序化技能帧条。

输入：新 Q 版左向透明静态图（高 371 / 底边 394）→ 输出 12 帧横排 WebP + stats。
与 `make-miner-patrol-guard.py` 的 `fallback-fist` / `fallback-info` 共用同一套
播放器契约：全片一个缩放系数、首帧站立高 371、底边 394、originX=首帧身体中心/帧宽。
守卫铁拳与巡逻信息优势直接复用旧脚本的 fallback 实现；本脚本补清除单元
（thrust / sweep / quake）与巡逻侦查攻击（scout）的确定性 2D 位移 + 光效。

用法：
  python3 tools/make-q-miner-attacks.py --skill miner.thrust \
    --frames-dir .evidence/character/battle/q_work/attack-frames/miner_thrust \
    --out public/assets/img/character/battle/miner_attack_thrust.webp \
    --stats .evidence/character/battle/q_work/stats/miner_thrust.json
"""
from __future__ import annotations

import argparse
import importlib.util
import json
import math
from datetime import datetime
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
FRAME_H = 400
FRAME_COUNT = 12
FRAME_MS = 55
FIGURE_H = 371
FIGURE_BOTTOM = 394
FRAME_MARGIN = 1
W, H = 640, 480
FEET_Y = 436
BASE_CX = 340


def _load(name: str, rel: str):
    spec = importlib.util.spec_from_file_location(name, ROOT / rel)
    assert spec and spec.loader
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


g = _load("q_miner_attack_base", "tools/make-miner-patrol-guard.py")

SKILLS = {
    "miner.thrust": {"frameWidth": 340, "hit": 5, "label": "钻头突进"},
    "miner.sweep": {"frameWidth": 340, "hit": 5, "label": "钻臂横扫"},
    "miner.quake": {"frameWidth": 340, "hit": 6, "label": "砸地冲击"},
    "miner.patrol.scout": {"frameWidth": 340, "hit": 5, "label": "侦查攻击"},
}

MOTION = {
    "miner.thrust": {
        "dx": [0, 4, 7, 2, -10, -18, -20, -13, -6, -2, 1, 0],
        "dy": [0, 1, 2, 0, 1, 0, 0, 0, 0, 0, 0, 0],
        "sx": [1, 0.992, 0.982, 0.99, 1.01, 1.025, 1.03, 1.015, 1.0, 0.995, 1.0, 1.0],
        "sy": [1, 0.994, 0.982, 0.995, 1.0, 0.985, 0.98, 0.992, 0.998, 1.0, 1.0, 1.0],
        "rot": [0, 1.5, 3, 0, -3, -6, -7, -4, -1, 0, 0, 0],
    },
    "miner.sweep": {
        "dx": [0, 3, 6, 1, -8, -14, -17, -12, -6, -2, 0, 0],
        "dy": [0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0],
        "sx": [1, 0.992, 0.982, 0.99, 1.005, 1.015, 1.02, 1.01, 1.0, 0.998, 1.0, 1.0],
        "sy": [1, 0.996, 0.988, 0.996, 1.0, 0.995, 0.99, 0.997, 1.0, 1.0, 1.0, 1.0],
        "rot": [0, 4, 8, -2, -9, -15, -17, -11, -5, -1, 0, 0],
    },
    "miner.quake": {
        "dx": [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
        "dy": [0, 1, 4, 7, 2, -12, 2, 3, 1, 0, 0, 0],
        "sx": [1, 1.015, 1.035, 1.05, 0.99, 0.96, 1.06, 1.025, 0.995, 0.99, 1.0, 1.0],
        "sy": [1, 0.985, 0.96, 0.935, 0.985, 1.035, 0.93, 0.97, 0.996, 1.0, 1.0, 1.0],
        "rot": [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    },
    "miner.patrol.scout": {
        "dx": [0, 5, 9, 3, -14, -30, -34, -23, -11, -4, 1, 0],
        "dy": [0, 0, 1, 0, 0, 0, 1, 1, 0, 0, 0, 0],
        "sx": [1, 0.99, 0.975, 0.985, 1.01, 1.035, 1.04, 1.02, 1.0, 0.995, 1.0, 1.0],
        "sy": [1, 0.995, 0.985, 0.99, 1.0, 0.98, 0.975, 0.988, 0.997, 1.0, 1.0, 1.0],
        "rot": [0, 2, 4, 0, -4, -8, -9, -5, -2, 0, 0, 0],
    },
}


def _star(size: int, alpha: int, outer=(255, 190, 96), inner=(255, 245, 214)) -> Image.Image:
    """白心 + 内星 + 外刺的冲击闪光（4× 超采样，颜色可按技能换）。"""
    ss = 4
    big = Image.new("RGBA", (size * ss, size * ss), (0, 0, 0, 0))
    d = ImageDraw.Draw(big)
    c = size * ss / 2
    for n, radii, fill in (
        (11, (0.48, 0.20), (*outer, int(alpha * 0.80))),
        (9, (0.36, 0.16), (*inner, int(alpha * 0.92))),
        (7, (0.24, 0.11), (255, 252, 240, alpha)),
    ):
        pts = []
        for k in range(n * 2):
            ang = math.tau * k / (n * 2) - math.pi / 2
            rr = size * ss * radii[0 if k % 2 == 0 else 1]
            pts.append((c + rr * math.cos(ang), c + rr * math.sin(ang)))
        d.polygon(pts, fill=fill)
    r = size * ss * 0.11
    d.ellipse((c - r, c - r, c + r, c + r), fill=(255, 255, 255, alpha))
    return big.resize((size, size), Image.Resampling.LANCZOS)


def _overlay() -> tuple[Image.Image, ImageDraw.ImageDraw]:
    ov = Image.new("RGBA", (W * 2, H * 2), (0, 0, 0, 0))
    return ov, ImageDraw.Draw(ov)


def _finish(layer: Image.Image, ov: Image.Image) -> Image.Image:
    return Image.alpha_composite(layer, ov.resize((W, H), Image.Resampling.LANCZOS))


def _speed_lines(d, body, n: int, alpha: int, color=(226, 241, 255), length=22) -> None:
    """在身体右侧画拖尾速度线（左向出招）。"""
    if n <= 0:
        return
    x0, y0, x1, y1 = body
    h = y1 - y0
    for k in range(n):
        yy = y0 + h * (0.24 + 0.13 * k)
        ln = length + 8 * k
        pts = [(2 * (x1 - 4), 2 * (yy - 3)), (2 * (x1 + ln), 2 * yy), (2 * (x1 - 4), 2 * (yy + 3))]
        d.polygon(pts, fill=(*color, max(40, alpha - 25 * k)))


def _burst_at(layer: Image.Image, cx: float, cy: float, size: int, alpha: int, outer, inner) -> Image.Image:
    tile = _star(size * 2, alpha, outer, inner)
    layer.alpha_composite(tile, (round(cx - tile.width / 2), round(cy - tile.height / 2)))
    return layer


def fx_thrust(i, layer, body, ctx):
    x0, y0, x1, y1 = body
    w, h = x1 - x0, y1 - y0
    ov, d = _overlay()
    # 蓄力：钻头尖（左下前方）聚气
    if 2 <= i <= 4:
        px, py = x0 + w * 0.10, y0 + h * 0.78
        r = 10 + 5 * (i - 2)
        d.ellipse((2 * (px - r), 2 * (py - r), 2 * (px + r), 2 * (py + r)), fill=(150, 235, 255, 120 + 35 * (i - 2)))
        d.ellipse((2 * (px - r * 0.45), 2 * (py - r * 0.45), 2 * (px + r * 0.45), 2 * (py + r * 0.45)), fill=(255, 255, 255, 220))
    # 冲刺速度线（身体后方）
    _speed_lines(d, body, [0, 0, 0, 1, 2, 3, 3, 2, 1, 0, 0, 0][i], 165, (225, 245, 255), 18)
    layer = _finish(layer, ov)
    # 命中闪光：钻头前方亮点
    if 4 <= i <= 7:
        size = [0, 0, 0, 0, 26, 44, 34, 20][i]
        alpha = [0, 0, 0, 0, 190, 255, 200, 130][i]
        layer = _burst_at(layer, x0 - size * 0.25, y0 + h * 0.42, size, alpha, (255, 170, 70), (188, 238, 255))
    return layer


def fx_sweep(i, layer, body, ctx):
    x0, y0, x1, y1 = body
    w, h = x1 - x0, y1 - y0
    cx, cy = x0 + w * 0.52, y0 + h * 0.46
    ov, d = _overlay()
    # 蓄力：钻头尖暖光
    if 2 <= i <= 3:
        px, py = x0 + w * 0.10, y0 + h * 0.78
        r = 12 + 5 * (i - 1)
        d.ellipse((2 * (px - r), 2 * (py - r), 2 * (px + r), 2 * (py + r)), fill=(255, 205, 110, 160))
        d.ellipse((2 * (px - r * 0.4), 2 * (py - r * 0.4), 2 * (px + r * 0.4), 2 * (py + r * 0.4)), fill=(255, 248, 225, 230))
    # 大弧横扫：外白 / 中金 / 内橙三层弧
    if 3 <= i <= 9:
        strength = {3: 0.45, 4: 0.85, 5: 1.0, 6: 0.95, 7: 0.75, 8: 0.5, 9: 0.3}[i]
        for k, (rx, ry, width, col) in enumerate(
            (
                (158, 168, 16, (255, 236, 190)),
                (146, 156, 9, (255, 198, 104)),
                (134, 144, 5, (255, 255, 255)),
            )
        ):
            a = int(225 * strength * (1.0 if k == 1 else 0.9))
            box = (2 * (cx - rx), 2 * (cy - ry), 2 * (cx + rx), 2 * (cy + ry))
            start, end = 104 + (1 - strength) * 14, 252 - (1 - strength) * 14
            d.arc(box, start=start, end=end, fill=(*col, a), width=width)
        # 弧尾光点
        for t in (0, 1, 2):
            yy = cy - 120 + 90 * t
            d.ellipse((2 * (x0 + 8), 2 * (yy - 6), 2 * (x0 + 22), 2 * (yy + 6)), fill=(255, 238, 196, int(170 * strength)))
    _speed_lines(d, body, [0, 0, 0, 1, 2, 2, 2, 1, 1, 0, 0, 0][i], 140, (255, 228, 180), 14)
    layer = _finish(layer, ov)
    if i == 5:
        layer = _burst_at(layer, x0 + 6, y0 + h * 0.62, 34, 235, (255, 180, 78), (255, 250, 226))
    return layer


def fx_quake(i, layer, body, ctx):
    x0, y0, x1, y1 = body
    w, h = x1 - x0, y1 - y0
    cx = x0 + w / 2
    feet = y1
    ov, d = _overlay()
    # 下砸风压线（f5）
    if i in (4, 5):
        for k in range(4):
            xx = cx - 70 + 45 * k
            d.line((2 * xx, 2 * (feet - 170), 2 * xx, 2 * (feet - 50)), fill=(255, 246, 214, 140 if i == 5 else 80), width=6)
    # 落地冲击环 + 裂纹 + 尘土
    if 6 <= i <= 10:
        k = i - 6
        strength = [1.0, 0.85, 0.62, 0.4, 0.2][k]
        rx, ry = 104 + 12 * k, 16 + 2 * k
        cy = feet - 4
        d.ellipse((2 * (cx - rx), 2 * (cy - ry), 2 * (cx + rx), 2 * (cy + ry)), outline=(255, 240, 198, int(235 * strength)), width=10)
        d.ellipse((2 * (cx - rx * 0.72), 2 * (cy - ry * 0.65), 2 * (cx + rx * 0.72), 2 * (cy + ry * 0.65)), outline=(255, 184, 92, int(210 * strength)), width=7)
        # 地面裂纹
        for t, ang in enumerate((-165, -140, -115, -65, -40, -15)):
            p0 = (cx + rx * 0.45 * math.cos(math.radians(ang)), cy + ry * 0.45 * math.sin(math.radians(ang)))
            p1 = (cx + rx * 0.9 * math.cos(math.radians(ang)), cy + ry * 0.8 * math.sin(math.radians(ang)))
            d.line((2 * p0[0], 2 * p0[1], 2 * p1[0], 2 * p1[1]), fill=(52, 38, 28, int(210 * strength)), width=6)
        # 尘土团
        for t, (ox, oy, rr) in enumerate(((-96, -10, 16), (96, -10, 16), (-70, -24, 12), (70, -24, 12), (-42, -6, 10), (42, -6, 10))):
            px, py = cx + ox * (0.7 + 0.06 * k), cy + oy - 5 * k
            d.ellipse((2 * (px - rr), 2 * (py - rr), 2 * (px + rr), 2 * (py + rr)), fill=(174, 142, 108, int(130 * strength)))
        # 落地瞬间的星芒
        if k == 0:
            layer = _finish(layer, ov)
            return _burst_at(layer, cx, cy - 18, 44, 235, (255, 176, 78), (255, 248, 220))
    layer = _finish(layer, ov)
    return layer


def fx_scout(i, layer, body, ctx):
    x0, y0, x1, y1 = body
    w, h = x1 - x0, y1 - y0
    cx, cy = x0 + w * 0.48, y0 + h * 0.28
    ov, d = _overlay()
    # 黄色扫描锥（独眼朝左前方扇形）
    if 2 <= i <= 8:
        strength = {2: 0.35, 3: 0.7, 4: 0.95, 5: 1.0, 6: 0.9, 7: 0.6, 8: 0.35}[i]
        apex = (cx - w * 0.12, cy)
        far_x = x0 - 56
        top = (far_x, cy - 76)
        bot = (far_x, cy + 72)
        d.polygon([(2 * apex[0], 2 * apex[1]), (2 * top[0], 2 * top[1]), (2 * bot[0], 2 * bot[1])], fill=(255, 214, 72, int(72 * strength)))
        d.line((2 * apex[0], 2 * apex[1], 2 * top[0], 2 * top[1]), fill=(255, 236, 152, int(200 * strength)), width=5)
        d.line((2 * apex[0], 2 * apex[1], 2 * bot[0], 2 * bot[1]), fill=(255, 236, 152, int(200 * strength)), width=5)
        # 扫描弧
        for rr in (48, 82):
            d.arc((2 * (apex[0] - rr), 2 * (apex[1] - rr), 2 * (apex[0] + rr), 2 * (apex[1] + rr)), start=118, end=242, fill=(255, 242, 176, int(180 * strength)), width=6)
    # 红白短斩痕
    if 4 <= i <= 7:
        strength = {4: 0.7, 5: 1.0, 6: 0.8, 7: 0.45}[i]
        p0 = (x0 - 18, y0 + h * 0.34)
        p1 = (x0 + 24, y0 + h * 0.56)
        d.line((2 * p0[0], 2 * p0[1], 2 * p1[0], 2 * p1[1]), fill=(255, 248, 240, int(240 * strength)), width=10)
        d.line((2 * (p0[0] + 4), 2 * (p0[1] + 8), 2 * (p1[0] + 4), 2 * (p1[1] + 8)), fill=(235, 76, 58, int(220 * strength)), width=6)
    _speed_lines(d, body, [0, 0, 0, 1, 2, 3, 3, 2, 1, 0, 0, 0][i], 155, (255, 241, 210), 20)
    layer = _finish(layer, ov)
    if 4 <= i <= 7:
        size = [0, 0, 0, 0, 22, 38, 28, 16][i]
        alpha = [0, 0, 0, 0, 190, 255, 190, 110][i]
        layer = _burst_at(layer, x0 - 10, y0 + h * 0.48, size, alpha, (255, 198, 70), (255, 250, 224))
    return layer


FX = {"miner.thrust": fx_thrust, "miner.sweep": fx_sweep, "miner.quake": fx_quake, "miner.patrol.scout": fx_scout}


def build(skill: str, source: Path, frames_dir: Path, out: Path, stats_path: Path, frame_w: int, hit: int) -> dict:
    cfg = SKILLS[skill]
    sprite = Image.open(source).convert("RGBA")
    box = sprite.getchannel("A").point(lambda v: 255 if v > 40 else 0).getbbox()
    if box is None:
        raise SystemExit(f"{source}: 找不到角色")
    fig = sprite.crop(box)
    fw, fh = fig.size
    mot = MOTION[skill]
    layers = []
    for i in range(FRAME_COUNT):
        layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        nw = max(1, round(fw * mot["sx"][i]))
        nh = max(1, round(fh * mot["sy"][i]))
        body_img = fig.resize((nw, nh), Image.Resampling.LANCZOS)
        cx = BASE_CX + mot["dx"][i]
        x = round(cx - nw / 2)
        y = round(FEET_Y + mot["dy"][i] - nh)
        layer.alpha_composite(body_img, (x, y))
        anchor = (cx, FEET_Y + mot["dy"][i])
        if mot["rot"][i]:
            layer = layer.rotate(mot["rot"][i], resample=Image.Resampling.BICUBIC, center=anchor)
        body = (x, y, x + nw, y + nh)
        layer = FX[skill](i, layer, body, (nw, nh))
        layers.append(layer)

    boxes = []
    for layer in layers:
        a = np.asarray(layer)[..., 3]
        ys, xs = np.where(a > 40)
        boxes.append((int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1))
    left = min(b[0] for b in boxes)
    top = min(b[1] for b in boxes)
    right = max(b[2] for b in boxes)
    bottom = max(b[3] for b in boxes)
    uw, uh = right - left, bottom - top
    first_h = boxes[0][3] - boxes[0][1]
    scale = FIGURE_H / first_h
    limit = "figure"
    if uh * scale > FIGURE_BOTTOM - FRAME_MARGIN:
        scale = (FIGURE_BOTTOM - FRAME_MARGIN) / uh
        limit = "height"
    if uw * scale > frame_w - 2 * FRAME_MARGIN:
        scale = (frame_w - 2 * FRAME_MARGIN) / uw
        limit = "width"
    width = max(1, round(uw * scale))
    height = max(1, round(uh * scale))
    draw_x = max(0, min(frame_w - width, int(round((frame_w - width) / 2))))
    draw_y = FIGURE_BOTTOM - height

    frames_dir = frames_dir.expanduser().resolve()
    frames_dir.mkdir(parents=True, exist_ok=True)
    cells, stats, imgs = [], [], []
    for i, layer in enumerate(layers):
        crop = layer.crop((left, top, right, bottom)).resize((width, height), Image.Resampling.LANCZOS)
        cell = Image.new("RGBA", (frame_w, FRAME_H), (0, 0, 0, 0))
        cell.alpha_composite(crop, (draw_x, draw_y))
        cell = g.eg.clean(cell)
        cell.save(frames_dir / f"f{i:02d}.png", "PNG")
        cbox = cell.getchannel("A").point(lambda v: 255 if v > 40 else 0).getbbox()
        imgs.append(cell)
        cells.append(cell)
        stats.append(
            {
                "index": i,
                "source": f"procedural:f{i:02d}",
                "bbox": [int(cbox[0]), int(cbox[1]), int(cbox[2]), int(cbox[3])],
                "h": int(cbox[3] - cbox[1]),
                "w": int(cbox[2] - cbox[0]),
                "bottom": int(cbox[3]),
                "cx": round((cbox[0] + cbox[2]) / 2, 1),
                "touchLeft": bool(cbox[0] <= 0),
                "touchRight": bool(cbox[2] >= frame_w),
                "touchTop": bool(cbox[1] <= 0),
                "touchBottom": bool(cbox[3] >= FRAME_H),
            }
        )
    sheet = Image.new("RGBA", (frame_w * FRAME_COUNT, FRAME_H), (0, 0, 0, 0))
    for i, cell in enumerate(imgs):
        sheet.alpha_composite(cell, (i * frame_w, 0))
    out = out.expanduser().resolve()
    out.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(out, "WEBP", quality=92, method=6)
    # frame0 的站立中心（不含光效）→ originX
    base_cx_t = draw_x + (BASE_CX - left) * scale
    origin_x = round(base_cx_t / frame_w, 5)
    heights = [s["h"] for s in stats]
    bottoms = [s["bottom"] for s in stats]
    widths = [s["w"] for s in stats]
    centers = [s["cx"] for s in stats]
    result = {
        "skill": skill,
        "unit": "patrol" if "patrol" in skill else "clear",
        "label": cfg["label"] + "（Q版程序化）",
        "jobId": f"procedural:q-{Path(source).stem}+12f-{skill.replace('.', '-')}-v1",
        "file": str(out.relative_to(ROOT)),
        "frames": FRAME_COUNT,
        "frameCount": FRAME_COUNT,
        "frameWidth": frame_w,
        "frameHeight": FRAME_H,
        "frameMs": FRAME_MS,
        "hitFrame": hit,
        "hitFrameSuggested": hit,
        "originX": origin_x,
        "originXMirrored": round(1.0 - origin_x, 5),
        "bodyCenterX": round(base_cx_t, 2),
        "sheet": [sheet.width, sheet.height],
        "baseline": {"figureHeight": FIGURE_H, "bottom": FIGURE_BOTTOM, "frameHeight": FRAME_H, "reference": str(source)},
        "placement": {
            "unionBox": [left, top, right, bottom],
            "unionW": uw,
            "unionH": uh,
            "scale": round(float(scale), 5),
            "scaledW": width,
            "scaledH": height,
            "drawX": draw_x,
            "drawY": draw_y,
            "scaleLimit": limit,
            "bodyHeight": round(first_h * scale, 1),
            "firstFrameBodyCenterX": round(base_cx_t, 2),
        },
        "measured": {
            "firstFrameHeight": heights[0],
            "figureHMin": min(heights),
            "figureHMax": max(heights),
            "bottomMin": min(bottoms),
            "bottomMax": max(bottoms),
            "widthMin": min(widths),
            "widthMax": max(widths),
            "centerXMin": round(min(centers), 1),
            "centerXMax": round(max(centers), 1),
            "centerXDrift": round(max(centers) - min(centers), 1),
            "touchEdges": sorted({edge for s in stats for edge in ("touchLeft", "touchRight", "touchTop", "touchBottom") if s[edge]}),
        },
        "cells": stats,
        "note": "Q版三头身静态图 + 程序化 2D 位移/旋转/光效（无 AI 重绘，头身比例全程一致）；时间点见 motion 数组与 hitFrame。",
        "generatedAt": datetime.now().astimezone().isoformat(timespec="seconds"),
    }
    stats_path = stats_path.expanduser().resolve()
    stats_path.parent.mkdir(parents=True, exist_ok=True)
    stats_path.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n")
    print(f"[q-attack] {skill}: {frame_w}×{FRAME_H}×{FRAME_COUNT} → {out.name} {sheet.width}×{sheet.height} · 首帧高 {heights[0]} · 底边 {min(bottoms)}–{max(bottoms)} · originX {origin_x} · [{limit}] · touch={result['measured']['touchEdges']}")
    return result


def main() -> None:
    p = argparse.ArgumentParser(description="Q 版矿工程序化技能帧条")
    p.add_argument("--skill", required=True, choices=sorted(SKILLS))
    p.add_argument("--source", type=Path, required=True)
    p.add_argument("--frames-dir", type=Path, required=True)
    p.add_argument("--out", type=Path, required=True)
    p.add_argument("--stats", type=Path, required=True)
    p.add_argument("--frame-width", type=int, default=None)
    p.add_argument("--hit", type=int, default=None)
    a = p.parse_args()
    cfg = SKILLS[a.skill]
    build(a.skill, a.source, a.frames_dir, a.out, a.stats, a.frame_width or cfg["frameWidth"], a.hit if a.hit is not None else cfg["hit"])


if __name__ == "__main__":
    main()
