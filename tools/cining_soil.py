#!/usr/bin/env python3
"""慈宁宫花坛 / 花池 / 树池的土面程序纹理（纯 Pillow + numpy，确定性、无 AI 生成）。

邮件 261：花坛泥土太平涂。这里提供一张 256×256 的**可无缝平铺**土面纹理，以及把纹理
铺进圆角石沿内侧 / 树池椭圆里的绘制函数：

  - 土色不是单一灰褐：低频的干湿色块（深湿腐殖土 → 暖赭干土）+ 中频土块 + 细颗粒；
  - 小卵石、土坷垃、砂粒、碎叶、细枝，全部按周期性坐标绘制，平铺无接缝；
  - 每块花坛再按自身种子补几颗不参与平铺的大卵石 / 碎叶 / 细枝，错开纹理相位，避免重复；
  - 石沿内侧的环境遮蔽（上/左强、右/下弱）、底缘被石沿反射的暖高光、沿边的湿痕与零星苔点；
  - 植被暗影改为模糊软椭圆（裁进土面），不再是原来那块不透明的平涂深绿椭圆。

供 `tools/compose-cining-map.py` 调用；`--check` 读取已生成的 8 块底图，实测每块花坛
内圈土面的亮度标准差 / 梯度 / 颜色数，并验证平铺纹理的四边接缝与内部相邻像素无异常。

  python3 tools/cining_soil.py --check [--json]
  python3 tools/cining_soil.py --preview     # 写 .tmp/cining-inspect/soil-*.png
"""
from __future__ import annotations

import importlib.util
import json
import math
import random
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter

sys.path.insert(0, str(Path(__file__).resolve().parent))
from cining_art import P, rgba  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
TILE_SIZE = 256
TILE_SEED = 20261220
OUT_DIR = ROOT / "public" / "assets" / "img" / "map" / "ch01" / "cining"
PREVIEW_DIR = ROOT / ".tmp" / "cining-inspect"

# 土面色阶（暗湿腐殖土 → 褐土 → 干土 → 暖赭砂土）
_SOIL_STOPS = np.array([0.0, 0.26, 0.52, 0.78, 1.0], dtype=np.float32)
_SOIL_COLORS = np.array(
    [
        [36, 28, 21],
        [58, 45, 33],
        [82, 66, 49],
        [104, 85, 63],
        [128, 106, 80],
    ],
    dtype=np.float32,
)
_OCHRE = np.array([156, 128, 90], dtype=np.float32)
_PEBBLES = [
    (132, 120, 102),
    (150, 134, 110),
    (112, 104, 90),
    (162, 146, 120),
    (122, 108, 88),
    (98, 90, 78),
    (140, 116, 88),
    (88, 80, 70),
]
_LEAF_COLORS = [(146, 106, 60), (118, 84, 50), (164, 128, 74), (106, 72, 44), (96, 74, 52), (132, 96, 62)]
_TWIG_DARK = (58, 42, 30, 220)
_TWIG_LIGHT = (142, 112, 78, 130)

_TILE_CACHE: dict[tuple[int, int], Image.Image] = {}


# ------------------------------------------------------------------ 周期噪声 / 纹理


def _fft_noise(rng: np.random.Generator, size: int, beta: float) -> np.ndarray:
    """频域整形的高斯噪声：天然周期边界 → 拼成任意大小的花坛都没有接缝。"""
    white = rng.standard_normal((size, size))
    spec = np.fft.fft2(white)
    fy = np.fft.fftfreq(size)[:, None]
    fx = np.fft.fftfreq(size)[None, :]
    fr = np.sqrt(fx * fx + fy * fy)
    fr[0, 0] = 1.0
    filt = 1.0 / np.power(fr, beta)
    filt[0, 0] = 0.0
    out = np.real(np.fft.ifft2(spec * filt))
    out -= out.mean()
    s = float(out.std())
    return out / (s or 1.0)


def _wrap_offsets(x: float, y: float, rx: float, ry: float, w: int, h: int):
    for ox in (-w, 0, w):
        if x + ox + rx < -1 or x + ox - rx > w + 1:
            continue
        for oy in (-h, 0, h):
            if y + oy + ry < -1 or y + oy - ry > h + 1:
                continue
            yield x + ox, y + oy


def _pebble(d: ImageDraw.ImageDraw, x: float, y: float, rx: float, ry: float, r: random.Random, *,
            alpha: int = 238, wrap: tuple[int, int] | None = None) -> None:
    col = r.choice(_PEBBLES)
    light = tuple(min(255, c + 24) for c in col)
    body = rgba(col, alpha)
    hi = rgba(light, 96)
    lo = rgba((46, 36, 27), 130)
    shadow = (24, 18, 14, 92)
    spots = _wrap_offsets(x, y, rx + 2, ry + 2, *wrap) if wrap else [(x, y)]
    for px, py in spots:
        # 先落影（右下），再石体、左上受光、右下暗沿 → 小尺度也有体积
        d.ellipse((px - rx - 0.4, py - ry + 0.9, px + rx + 1.6, py + ry + 2.2), fill=shadow)
        d.ellipse((px - rx, py - ry, px + rx, py + ry), fill=body)
        d.ellipse((px - rx * 0.68, py - ry * 0.74, px + rx * 0.12, py - ry * 0.04), fill=hi)
        d.arc((px - rx * 0.96, py - ry * 0.94, px + rx * 0.96, py + ry * 0.96), 12, 148, fill=lo)


def _clod(d: ImageDraw.ImageDraw, x: float, y: float, r0: float, col, light, alpha: int, *,
          wrap: tuple[int, int] | None = None) -> None:
    spots = _wrap_offsets(x, y, r0 + 2, r0 + 2, *wrap) if wrap else [(x, y)]
    shadow = (26, 20, 15, 96)
    body = rgba(col, alpha)
    hi = rgba(light, int(alpha * 0.58))
    for px, py in spots:
        d.ellipse((px - r0 * 0.95 + 0.6, py - r0 * 0.62 + 0.9, px + r0 * 1.05 + 0.6, py + r0 * 0.74 + 1.1), fill=shadow)
        d.ellipse((px - r0, py - r0 * 0.72, px + r0, py + r0 * 0.72), fill=body)
        d.ellipse((px - r0 * 0.78, py - r0 * 0.66, px + r0 * 0.08, py - r0 * 0.04), fill=hi)


def _leaf_poly(cx: float, cy: float, length: float, width: float, ang: float) -> list[tuple[float, float]]:
    ca, sa = math.cos(ang), math.sin(ang)
    pts: list[tuple[float, float]] = []
    for k in range(10):
        t = math.tau * k / 10
        lx = math.cos(t) * length / 2
        ly = math.sin(t) * width / 2
        if k % 2 == 1:  # 略尖的叶尖
            lx *= 0.86
        pts.append((cx + lx * ca - ly * sa, cy + lx * sa + ly * ca))
    return pts


def _leaf(d: ImageDraw.ImageDraw, x: float, y: float, length: float, width: float, ang: float, r: random.Random, *,
          wrap: tuple[int, int] | None = None) -> None:
    col = r.choice(_LEAF_COLORS)
    light = tuple(min(255, c + 28) for c in col)
    pts = _leaf_poly(x, y, length, width, ang)
    shadow_pts = [(px + 0.8, py + 1.1) for px, py in pts]
    spine = [(x - math.cos(ang) * length * 0.36, y - math.sin(ang) * length * 0.36),
             (x + math.cos(ang) * length * 0.36, y + math.sin(ang) * length * 0.36)]
    offsets = _wrap_offsets(x, y, length, length, *wrap) if wrap else [(0.0, 0.0)]
    for ox, oy in offsets:
        d.polygon([(px + ox, py + oy) for px, py in shadow_pts], fill=(24, 18, 14, 86))
        d.polygon([(px + ox, py + oy) for px, py in pts], fill=rgba(col, r.randint(196, 236)))
        d.line([(px + ox, py + oy) for px, py in spine], fill=rgba(light, 118), width=1)


def _twig(d: ImageDraw.ImageDraw, x: float, y: float, length: float, ang: float, r: random.Random, *,
          wrap: tuple[int, int] | None = None) -> None:
    bend = r.uniform(-0.25, 0.25)
    ca, sa = math.cos(ang), math.sin(ang)
    x1, y1 = x + ca * length * 0.55, y + sa * length * 0.55
    x2 = x1 + math.cos(ang + bend) * length * 0.45
    y2 = y1 + math.sin(ang + bend) * length * 0.45
    offsets = _wrap_offsets(x, y, length, length, *wrap) if wrap else [(0.0, 0.0)]
    for ox, oy in offsets:
        d.line((x + ox + 0.8, y + oy + 1.2, x1 + ox + 0.8, y1 + oy + 1.2, x2 + ox + 0.8, y2 + oy + 1.2),
               fill=(22, 16, 12, 100), width=2)
        d.line((x + ox, y + oy, x1 + ox, y1 + oy, x2 + ox, y2 + oy), fill=_TWIG_DARK, width=2)
        d.line((x + ox, y + oy - 0.8, x1 + ox, y1 + oy - 0.8), fill=_TWIG_LIGHT, width=1)


def soil_tile(size: int = TILE_SIZE, seed: int = TILE_SEED) -> Image.Image:
    """256×256 RGBA 可无缝平铺的写实土面（源 px；运行时 2× NEAREST 显示）。"""
    key = (size, seed)
    if key in _TILE_CACHE:
        return _TILE_CACHE[key]
    rng = np.random.default_rng(seed)
    low = _fft_noise(rng, size, 2.05)   # 干湿大色块
    low2 = _fft_noise(rng, size, 2.35)  # 暖赭土斑
    mid = _fft_noise(rng, size, 1.32)   # 土块 / 团粒
    fine = _fft_noise(rng, size, 0.42)  # 细砂颗粒
    t = np.clip(0.5 + 0.235 * low + 0.09 * mid, 0.0, 1.0)
    rgb = np.stack([np.interp(t, _SOIL_STOPS, _SOIL_COLORS[:, i]) for i in range(3)], axis=-1).astype(np.float32)
    warm = np.clip(0.5 + 0.32 * low2, 0.0, 1.0)[..., None]
    rgb += (_OCHRE - rgb) * warm * 0.24
    grain = (0.5 * mid + 0.5 * fine)[..., None]
    rgb += grain * np.array([11.0, 9.5, 8.0], dtype=np.float32)
    rgb = np.clip(rgb, 0, 255).astype(np.uint8)
    img = Image.fromarray(rgb, "RGB")
    d = ImageDraw.Draw(img, "RGBA")
    r = random.Random(seed ^ 0x5A17)
    wrap = (size, size)

    # 1) 细砂与暗碎屑（底噪之后的小颗粒）
    for _ in range(int(size * size / 360)):
        x, y = r.uniform(0, size), r.uniform(0, size)
        s = r.uniform(0.45, 1.05)
        col = r.choice([(172, 150, 118, 96), (150, 128, 100, 84), (38, 29, 22, 118), (26, 20, 15, 100)])
        d.ellipse((x - s, y - s, x + s, y + s), fill=col)

    # 2) 暗色小土隙 / 干土碎块（团粒起伏）
    for _ in range(int(size * size / 620)):
        x, y = r.uniform(0, size), r.uniform(0, size)
        dark = r.random() < 0.6
        r0 = r.uniform(1.4, 3.3)
        if dark:
            _clod(d, x, y, r0, (42, 32, 24), (76, 61, 46), r.randint(92, 136), wrap=wrap)
        else:
            _clod(d, x, y, r0, (120, 100, 76), (152, 128, 98), r.randint(72, 112), wrap=wrap)

    # 3) 小卵石（约 1 颗 / 1100 px²，圆润 + 受光 + 落影）
    for _ in range(int(size * size / 1250)):
        rx = r.uniform(1.8, 4.1)
        ry = rx * r.uniform(0.62, 0.9)
        _pebble(d, r.uniform(0, size), r.uniform(0, size), rx, ry, r, alpha=r.randint(205, 245), wrap=wrap)

    # 4) 极小的石屑 / 砂砾（半埋在土里，alpha 较低）
    for _ in range(int(size * size / 4200)):
        rx = r.uniform(0.9, 1.7)
        _pebble(d, r.uniform(0, size), r.uniform(0, size), rx, rx * 0.8, r, alpha=r.randint(130, 185), wrap=wrap)

    # 5) 碎落叶与细枝
    for _ in range(max(4, int(size * size / 5200))):
        _leaf(d, r.uniform(0, size), r.uniform(0, size), r.uniform(5.5, 11.0), r.uniform(2.2, 4.2),
              r.uniform(0, math.tau), r, wrap=wrap)
    for _ in range(max(2, int(size * size / 13000))):
        _twig(d, r.uniform(0, size), r.uniform(0, size), r.uniform(9, 20), r.uniform(0, math.tau), r, wrap=wrap)

    # 6) 极稀疏的苔点（主要苔痕仍在花坛沿边，见 _edge_layer）
    for _ in range(10):
        x, y = r.uniform(0, size), r.uniform(0, size)
        for _ in range(r.randint(2, 4)):
            px, py = x + r.uniform(-3, 3), y + r.uniform(-3, 3)
            s = r.uniform(0.8, 1.8)
            d.ellipse((px - s, py - s, px + s, py + s), fill=rgba((92, 112, 66), r.randint(50, 95)))

    out = img.filter(ImageFilter.GaussianBlur(0.42)).convert("RGBA")
    _TILE_CACHE[key] = out
    return out


# ------------------------------------------------------------------ 铺进花坛


def _tiled_crop(tile: Image.Image, w: int, h: int, ox: int, oy: int) -> Image.Image:
    arr = np.asarray(tile)
    t = arr.shape[0]
    ys = (np.arange(h) + oy) % t
    xs = (np.arange(w) + ox) % t
    return Image.fromarray(arr[np.ix_(ys, xs)].copy(), "RGBA")


def _rounded_mask(w: int, h: int, radius: float) -> Image.Image:
    m = Image.new("L", (w, h), 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, w - 1, h - 1), radius=max(0, radius), fill=255)
    return m


def _ellipse_mask(w: int, h: int) -> Image.Image:
    m = Image.new("L", (w, h), 0)
    ImageDraw.Draw(m).ellipse((0, 0, w - 1, h - 1), fill=255)
    return m


def _edge_layer(w: int, h: int, tile_crop: Image.Image, mask: Image.Image, *,
                strength: float = 1.0, damp: float = 1.0, moss: float = 1.0) -> Image.Image:
    """石沿内侧接触影 + 底缘暖反光 + 沿边湿痕 + 零星苔点（全部由 mask 裁切）。"""
    arr = np.asarray(tile_crop).astype(np.float32)
    lum = arr[..., 0] * 0.3 + arr[..., 1] * 0.59 + arr[..., 2] * 0.11
    nz = (lum - float(lum.mean())) / (float(lum.std()) or 1.0)
    yy = np.arange(h, dtype=np.float32)[:, None]
    xx = np.arange(w, dtype=np.float32)[None, :]
    top, left = yy, xx
    right, bot = (w - 1) - xx, (h - 1) - yy
    dmin = np.minimum(np.minimum(top, left), np.minimum(right, bot))
    m = np.asarray(mask).astype(np.float32) / 255.0

    # 石沿高于土面：上 / 左内壁投影更重（暮春午后，光从左上斜下）
    shade_a = strength * (104.0 * np.exp(-top / 2.6) + 44.0 * np.exp(-left / 2.4)
                          + 15.0 * np.exp(-right / 3.0) + 22.0 * np.exp(-bot / 2.8))
    shade_a *= np.clip(0.86 + 0.075 * nz, 0.55, 1.12)
    warm_a = strength * (24.0 * np.exp(-bot / 1.7) + 13.0 * np.exp(-right / 1.5))
    edge = np.exp(-dmin / 4.6)
    wet_a = damp * np.clip(edge * (0.58 + 0.30 * nz), 0.0, 0.95) * 104.0
    moss_a = moss * np.clip(edge * np.clip(nz - 0.22, 0.0, 2.2) * 0.6, 0.0, 0.6) * 118.0
    layers = [
        ((20, 14, 10), shade_a),
        ((238, 206, 158), warm_a),
        ((40, 35, 25), wet_a),
        ((88, 108, 64), moss_a),
    ]
    prem = np.zeros((h, w, 3), dtype=np.float32)
    out_a = np.zeros((h, w), dtype=np.float32)
    for col, a in layers:
        a = np.clip(a, 0.0, 255.0) * m
        an = a / 255.0
        prem = np.array(col, dtype=np.float32) * an[..., None] + prem * (1.0 - an[..., None])
        out_a = an + out_a * (1.0 - an)
    safe = np.where(out_a > 1e-4, out_a, 1.0)
    rgb = np.clip(prem / safe[..., None], 0, 255).astype(np.uint8)
    alpha = np.clip(out_a * 255.0, 0, 255).astype(np.uint8)
    return Image.fromarray(np.dstack([rgb, alpha]), "RGBA")


def _bed_details(d: ImageDraw.ImageDraw, w: int, h: int, r: random.Random) -> None:
    """每块花坛独有的几件东西（不参与平铺）：错开纹理相位、打破重复。"""
    area = max(1, w * h)
    n_big = max(1, min(8, area // 3600))
    for _ in range(n_big):
        rx = r.uniform(2.4, 4.6)
        _pebble(d, r.uniform(5, max(5.5, w - 6)), r.uniform(4, max(4.5, h - 5)), rx, rx * r.uniform(0.6, 0.86), r, alpha=242)
    for _ in range(max(1, min(6, area // 5200))):
        rx = r.uniform(1.3, 2.2)
        _pebble(d, r.uniform(4, max(4.5, w - 5)), r.uniform(3, max(3.5, h - 4)), rx, rx * 0.8, r, alpha=r.randint(170, 220))
    for _ in range(max(1, min(5, area // 7000))):
        _leaf(d, r.uniform(6, max(6.5, w - 7)), r.uniform(5, max(5.5, h - 6)), r.uniform(6.5, 12.0), r.uniform(2.6, 4.4),
              r.uniform(0, math.tau), r)
    if area > 3000 and r.random() < 0.72:
        _twig(d, r.uniform(8, max(9, w - 22)), r.uniform(6, max(6.5, h - 7)), r.uniform(10, min(24.0, w * 0.32)),
              r.uniform(-0.5, 0.5) + (0 if r.random() < 0.5 else math.pi), r)


def _paint_shape(canvas: Image.Image, rect: tuple[int, int, int, int], mask: Image.Image, *,
                 seed: int, wrap_phase: bool = True, edge_strength: float = 1.0, damp: float = 1.0,
                 moss: float = 1.0, details: bool = True,
                 shade: tuple[float, float, float, float, int] | None = None) -> None:
    """rect=(x0,y0,x1,y1) 含端点；mask 为形状的 L 蒙版（与 rect 等大）。"""
    x0, y0, x1, y1 = rect
    w, h = x1 - x0 + 1, y1 - y0 + 1
    if w <= 0 or h <= 0:
        return
    tile = soil_tile()
    r = random.Random(seed)
    ox = r.randrange(0, tile.width) if wrap_phase else 0
    oy = r.randrange(0, tile.height) if wrap_phase else 0
    fill = _tiled_crop(tile, w, h, ox, oy)
    if details:
        d = ImageDraw.Draw(fill, "RGBA")
        _bed_details(d, w, h, r)
    fill.putalpha(mask)
    canvas.alpha_composite(fill, (x0, y0))
    canvas.alpha_composite(_edge_layer(w, h, _tiled_crop(tile, w, h, ox, oy), mask,
                                       strength=edge_strength, damp=damp, moss=moss), (x0, y0))
    if shade is not None:
        cx, cy, rx, ry, alpha = shade
        layer = Image.new("L", (w, h), 0)
        ld = ImageDraw.Draw(layer)
        ld.ellipse((cx - rx, cy - ry, cx + rx, cy + ry), fill=alpha)
        # 第二团偏心的淡叶影：暗影有轻重变化，不是一块平涂
        rr = random.Random(seed ^ 0x9E37)
        sx = cx + rr.uniform(-rx * 0.32, rx * 0.32)
        sy = cy + rr.uniform(-ry * 0.18, ry * 0.18)
        ld.ellipse((sx - rx * 0.52, sy - ry * 0.6, sx + rx * 0.52, sy + ry * 0.6), fill=int(alpha * 0.45))
        layer = layer.filter(ImageFilter.GaussianBlur(max(1.0, min(rx, ry) * 0.36)))
        a = ImageChops.multiply(layer, mask)
        patch = Image.new("RGBA", (w, h), (26, 38, 28, 255))
        patch.putalpha(a)
        canvas.alpha_composite(patch, (x0, y0))


def paint_soil_bed(canvas: Image.Image, rect: tuple[int, int, int, int], radius: float, *,
                   seed: int, shade: tuple[float, float, float, float, int] | None = None,
                   edge_strength: float = 1.0, damp: float = 1.0, moss: float = 1.0, details: bool = True) -> None:
    """把土面纹理铺进石沿内侧的圆角矩形（rect 为 PIL rounded_rectangle 的含端点坐标）。"""
    x0, y0, x1, y1 = (int(round(v)) for v in rect)
    rect = (x0, y0, x1, y1)
    w, h = x1 - x0 + 1, y1 - y0 + 1
    _paint_shape(canvas, rect, _rounded_mask(w, h, radius), seed=seed, edge_strength=edge_strength,
                 damp=damp, moss=moss, details=details, shade=shade)


def paint_soil_ellipse(canvas: Image.Image, rect: tuple[int, int, int, int], *, seed: int,
                       edge_strength: float = 0.8, damp: float = 0.7, moss: float = 0.7,
                       details: bool = True) -> None:
    """树池石圈里的椭圆土面（rect 含端点）。"""
    x0, y0, x1, y1 = (int(round(v)) for v in rect)
    rect = (x0, y0, x1, y1)
    w, h = x1 - x0 + 1, y1 - y0 + 1
    _paint_shape(canvas, rect, _ellipse_mask(w, h), seed=seed, edge_strength=edge_strength,
                 damp=damp, moss=moss, details=details, shade=None)


# ------------------------------------------------------------------ 自检 / 预览


def _soil_rects():
    """从 C1 房间数据 + 现有生成脚本的同一套分区规则推出 14 块花坛的土面矩形（全局源 px）。"""
    spec = importlib.util.spec_from_file_location("compose_cining_map", ROOT / "tools" / "compose-cining-map.py")
    mod = importlib.util.module_from_spec(spec)
    assert spec.loader is not None
    spec.loader.exec_module(mod)
    data = mod.parse_room((ROOT / "src" / "map" / "rooms" / "ch01-cining.ts").read_text())
    rows, terrain, gates = data["ascii"], data["terrain"], data["gates"]
    props = data.get("props", [])
    prop_kind = {tuple(p["at"]): p["kind"] for p in props}
    planter_cells = {c for c, k in prop_kind.items() if k == "planter"}
    rock_cells = {c for c, k in prop_kind.items() if k == "rock"}
    cols, rws = mod.COLS, mod.ROWS
    S = mod.S
    water: set[tuple[int, int]] = set()
    walls: set[tuple[int, int]] = set()
    for r in range(rws):
        for c in range(cols):
            t, ch = terrain[r][c], rows[r][c]
            if (t == "x" or ch == "#") and (c, r) not in rock_cells and (c, r) not in planter_cells:
                walls.add((c, r))
            elif t in ("w", "b"):
                water.add((c, r))
    for key in ("westBridge", "eastBridge"):
        for cell in gates.get(key, []):
            if 0 <= cell[0] < cols and 0 <= cell[1] < rws and rows[cell[1]][cell[0]] != "#":
                water.add(tuple(cell))
    bed: set[tuple[int, int]] = set()
    for comp in mod.biggest_components(walls, min_size=1):
        if len(comp) > 24:
            continue
        if any(c in (0, cols - 1) or r in (0, rws - 1) for c, r in comp):
            continue
        xs = [c for c, _ in comp]
        ys = [r for _, r in comp]
        if max(xs) - min(xs) > 7 or max(ys) - min(ys) > 7:
            continue
        bed |= comp
    rest = set(planter_cells)
    rects: list[dict] = []
    for comp in mod.biggest_components(bed, min_size=1):
        comp = set(comp)
        changed = True
        while changed:
            changed = False
            for pc in list(rest):
                if any((pc[0] + dx, pc[1] + dy) in comp for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                    comp.add(pc)
                    rest.discard(pc)
                    changed = True
        xs = [c for c, _ in comp]
        ys = [r for _, r in comp]
        bx0, by0, bx1, by1 = min(xs) * S, min(ys) * S, (max(xs) + 1) * S, (max(ys) + 1) * S
        rects.append({"kind": "5c", "cells": [min(xs), min(ys), max(xs), max(ys)],
                      "rect": [bx0 + 8, by0 + 9, bx1 - 8, by1 - 8]})
    for comp in mod.biggest_components(rest, min_size=1):
        xs = [c for c, _ in comp]
        ys = [r for _, r in comp]
        minx, maxx, miny, maxy = min(xs), max(xs), min(ys), max(ys)
        bx0, by0 = minx * S, miny * S
        bw, bh = (maxx - minx + 1) * S, (maxy - miny + 1) * S
        rects.append({"kind": "5d", "cells": [minx, miny, maxx, maxy],
                      "rect": [bx0 + 7, by0 + 7, bx0 + bw - 8, by0 + bh - 8]})
    return rects


def _stitch_terrain() -> Image.Image:
    full = Image.new("RGB", (48 * 48, 72 * 48))
    for br in range(4):
        for bc in range(2):
            im = Image.open(OUT_DIR / f"terrain-{br * 2 + bc}.webp").convert("RGB")
            full.paste(im, (bc * 1152, br * 864))
    return full


def _measure(reg: np.ndarray) -> dict:
    """一块土面内圈的统计量：亮度标准差 / 相邻像素梯度 / 颜色数 / 均值。"""
    reg = reg.astype(np.float32)
    lum = reg[..., 0] * 0.2126 + reg[..., 1] * 0.7152 + reg[..., 2] * 0.0722
    return {
        "std": float(lum.std()),
        "hgrad": float(np.abs(np.diff(lum, axis=1)).mean()),
        "vgrad": float(np.abs(np.diff(lum, axis=0)).mean()) if lum.shape[0] > 1 else 0.0,
        "uniq": int(len(np.unique(reg.reshape(-1, 3), axis=0))),
        "mean": [round(float(v), 1) for v in reg.mean(axis=(0, 1))],
    }


def run_selftest() -> dict:
    """反向证明：把旧版「平涂土色 + 不透明深绿椭圆」喂给同一套量法，必须被判为平涂。"""
    w, h = 260, 116
    flat = Image.new("RGB", (w, h), (86, 76, 61))
    d = ImageDraw.Draw(flat, "RGBA")
    d.ellipse((6, h * 0.34, w - 6, h * 0.86), fill=(34, 50, 38, 255))
    m = _measure(np.asarray(flat))
    flat_flagged = m["std"] < 9.0 or max(m["hgrad"], m["vgrad"]) < 1.2
    # 同一尺寸下换成程序土纹 + 软影，必须通过阈值
    good = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    paint_soil_bed(good, (0, 0, w - 1, h - 1), 6, seed=777, shade=(w / 2, h * 0.6, w / 2 - 12, h * 0.16, 90))
    g = _measure(np.asarray(good.convert("RGB")))
    textured_ok = g["std"] >= 9.0 and max(g["hgrad"], g["vgrad"]) >= 1.2
    return {"ok": bool(flat_flagged and textured_ok), "flat": {k: (round(v, 2) if isinstance(v, float) else v) for k, v in m.items()},
            "flatFlagged": bool(flat_flagged), "textured": {k: (round(v, 2) if isinstance(v, float) else v) for k, v in g.items()},
            "texturedPass": bool(textured_ok)}


def run_check() -> dict:
    full = _stitch_terrain()
    arr = np.asarray(full).astype(np.float32)
    beds = []
    failures: list[str] = []
    for i, rec in enumerate(_soil_rects()):
        x0, y0, x1, y1 = rec["rect"]
        # 量「内圈」：四边各让 7px，主要衡量土面本身的纹理，而不是只靠沿边阴影撑方差
        reg = arr[y0 + 7:y1 - 6, x0 + 7:x1 - 6]
        m = _measure(reg)
        lum = reg[..., 0] * 0.2126 + reg[..., 1] * 0.7152 + reg[..., 2] * 0.0722
        std = m["std"]
        hgrad, vgrad, uniq, mean = m["hgrad"], m["vgrad"], m["uniq"], m["mean"]
        # 小土面像素本来就少（最窄的内圈只有 67×18），颜色数按面积给下限
        min_uniq = min(600, max(300, int(lum.size) // 4))
        row = {"index": i, "kind": rec["kind"], "cells": rec["cells"], "size": [int(reg.shape[1]), int(reg.shape[0])],
               "std": round(std, 2), "hgrad": round(hgrad, 2), "vgrad": round(vgrad, 2), "unique": uniq,
               "minUnique": min_uniq, "mean": mean}
        beds.append(row)
        if std < 9.0:
            failures.append(f"bed{i} {rec['kind']} {rec['cells']} 内圈亮度标准差 {std:.2f} < 9（仍偏平涂）")
        if max(hgrad, vgrad) < 1.2:
            failures.append(f"bed{i} {rec['kind']} {rec['cells']} 内圈相邻像素梯度 {hgrad:.2f}/{vgrad:.2f} < 1.2")
        if uniq < min_uniq:
            failures.append(f"bed{i} {rec['kind']} {rec['cells']} 内圈颜色数 {uniq} < {min_uniq}")

    # 平铺接缝：环绕边界的相邻像素差应与内部相邻列 / 行同量级（不出现硬缝）
    tile = np.asarray(soil_tile().convert("RGB")).astype(np.float32)
    lum = tile[..., 0] * 0.2126 + tile[..., 1] * 0.7152 + tile[..., 2] * 0.0722
    col_d = np.abs(lum[:, 1:] - lum[:, :-1]).mean(axis=0)
    row_d = np.abs(lum[1:, :] - lum[:-1, :]).mean(axis=1)
    wrap_col = float(np.abs(lum[:, 0] - lum[:, -1]).mean())
    wrap_row = float(np.abs(lum[0, :] - lum[-1, :]).mean())
    med_col, med_row = float(np.median(col_d)), float(np.median(row_d))
    seam = {"wrap_col": round(wrap_col, 2), "wrap_row": round(wrap_row, 2),
            "median_col": round(med_col, 2), "median_row": round(med_row, 2),
            "max_col": round(float(col_d.max()), 2), "max_row": round(float(row_d.max()), 2),
            "tile_std": round(float(lum.std()), 2)}
    if wrap_col > max(med_col * 1.6, med_col + 1.2):
        failures.append(f"纹理左右接缝 {wrap_col:.2f} 明显大于内部相邻列中位 {med_col:.2f}")
    if wrap_row > max(med_row * 1.6, med_row + 1.2):
        failures.append(f"纹理上下接缝 {wrap_row:.2f} 明显大于内部相邻行中位 {med_row:.2f}")
    return {"ok": not failures, "beds": beds, "seam": seam, "failures": failures}


def run_preview() -> None:
    PREVIEW_DIR.mkdir(parents=True, exist_ok=True)
    tile = soil_tile()
    tile.save(PREVIEW_DIR / "soil-tile-1x.png")
    rep = Image.new("RGB", (TILE_SIZE * 2, TILE_SIZE))
    rep.paste(tile.convert("RGB"), (0, 0))
    rep.paste(tile.convert("RGB"), (TILE_SIZE, 0))
    # 只是把同一张无缝图并排双份（横向 2 连），用来肉眼检查接缝
    rep.resize((rep.width * 2, rep.height * 2), Image.NEAREST).save(PREVIEW_DIR / "soil-tile-2x2x2.png")
    # 30× 40 小样里的细节放大 4×（最近邻，模拟实机 2× 显示 + 查看放大）
    crop = tile.convert("RGB").crop((0, 0, 120, 90)).resize((480, 360), Image.NEAREST)
    crop.save(PREVIEW_DIR / "soil-tile-zoom.png")
    print(f"[soil] preview -> {PREVIEW_DIR / 'soil-tile-1x.png'}")


def main() -> None:
    if "--check" in sys.argv:
        res = run_check()
        if "--json" in sys.argv:
            print(json.dumps(res, ensure_ascii=False))
        else:
            for row in res["beds"]:
                print(f"[soil] {row['kind']} {row['cells']} 内圈 {row['size'][0]}×{row['size'][1]} "
                      f"std={row['std']} grad={row['hgrad']}/{row['vgrad']} colors={row['unique']} mean={row['mean']}")
            print(f"[soil] seam {res['seam']}")
            for f in res["failures"]:
                print(f"[soil] FAIL {f}")
            print(f"[soil] {'OK' if res['ok'] else 'FAILED'}: {len(res['beds'])} beds")
        sys.exit(0 if res["ok"] else 1)
    if "--selftest" in sys.argv:
        res = run_selftest()
        if "--json" in sys.argv:
            print(json.dumps(res, ensure_ascii=False))
        else:
            print(f"[soil] selftest flat={res['flat']} flagged={res['flatFlagged']} "
                  f"textured={res['textured']} pass={res['texturedPass']}")
            print(f"[soil] {'OK' if res['ok'] else 'FAILED'}")
        sys.exit(0 if res["ok"] else 1)
    if "--preview" in sys.argv:
        run_preview()
        return
    print(__doc__)


if __name__ == "__main__":
    main()
