#!/usr/bin/env python3
"""御膳房战斗舞台（纯地面）：用探索层同一套地砖重拼，不重新生成。

为什么要重拼（2026-12-12「全面美化」WP3）
----------------------------------------
旧图是「从厨房地图裁一块地面 → 左右镜像铺满」：正中留下一条镜像竖缝，石板又大又平、
整体灰黑，读起来像一面墙而不是地面。

做法
----
* 源图 = `assets-src/map/ch01/kitchen-map/raw/floor-stone.png` —— 探索层 `kitchen.webp` 的地砖底图
  （`tools/compose-kitchen-map.py` 把它铺满 32×64 格），**同一张贴图、同一套石板，不重新 AI 生成**。
* 只裁一块、不镜像 → 没有竖缝；同一张地砖按 `SCALE=2` 放大（探索层是 3×：战斗镜头比探索层远，
  角色 170–200 高，按 2× 铺时角色与石板的比例和探索层接近，屏幕里也能看到三四列错缝）。
* 暖色灶房地面光：中央一片炉火暖光池 + 左上角斜进来的火光，石面在光里反光、砖缝保持暗；
  四角压成冷墨（不是纯黑），顶部略暗给页眉让位。
* **纯地面**：不画墙、门、货架、砧板（AGENTS.md §5「御膳房战斗背景」）。

用法
----
    python3 tools/compose-kitchen-battle-plate.py

输出
----
    public/assets/img/battle/ch01/kitchen_hall.webp   720×1280, WebP ≤ 400 KB
"""

from __future__ import annotations

import pathlib
import random

import numpy as np
from PIL import Image, ImageEnhance, ImageFilter

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / "assets-src/map/ch01/kitchen-map/raw/floor-stone.png"
OUT = ROOT / "public/assets/img/battle/ch01/kitchen_hall.webp"

PW, PH = 720, 1280
# 显示比例：探索层把原图按 32 px/格铺开、显示成 96 设计 px/格（3×，一块石板 ≈ 225 设计 px）。
# 战斗镜头比探索层远一点（角色 170–200 高），按 2× 铺：一块石板 ≈ 150 设计 px，
# 角色与石板的比例和探索层接近，屏幕里也能看到三四列错缝 —— 竖缝一多才读得出「铺在地上的砖」。
# **只改显示比例，不改贴图、不重新生成。**
SCALE = 2
CROP_W, CROP_H = PW // SCALE, PH // SCALE  # 360 × 640 原图像素
# 裁切起点：竖缝落在输出 x ≈ 94 / 244 / 394 / 544，正中 360 落在一块石板的中间（不压缝）。
CROP_X, CROP_Y = 110, 48

# 战场几何中心在舞台图上的位置：`addCoverImage` 按中心对齐，11 点位网格的中心略高于屏幕中心。
ARENA = (360, 628)
SEED = 20261212
MAX_BYTES = 400 * 1024


def build_floor() -> Image.Image:
    """裁一块地砖并放大到 720×1280（不镜像、不拉伸比例）。"""
    src = Image.open(SRC).convert("RGB")
    box = (CROP_X, CROP_Y, CROP_X + CROP_W, CROP_Y + CROP_H)
    floor = src.crop(box).resize((PW, PH), Image.LANCZOS)
    # 2× 放大会糊一点：轻度锐化把砖缝找回来（阈值 3 = 只提有对比的边，不给噪点加盐）。
    return floor.filter(ImageFilter.UnsharpMask(radius=1.6, percent=80, threshold=3))


def grade(floor: Image.Image) -> Image.Image:
    """调色 + 灶房地面光（numpy，确定性）。"""
    # 原图是夜里石砖（均值约 50/255），先提亮再压光，否则整张图会黑成一团。
    floor = ImageEnhance.Brightness(floor).enhance(1.45)
    floor = ImageEnhance.Contrast(floor).enhance(1.16)
    arr = np.asarray(floor).astype(np.float32) / 255.0
    lum = arr @ np.array([0.299, 0.587, 0.114], dtype=np.float32)

    yy, xx = np.mgrid[0:PH, 0:PW].astype(np.float32)
    y01 = yy / (PH - 1)

    # 竖向曝光：顶部略暗（页眉压着），中段最亮（站位区），底部收一点（指令面板压着）。
    ramp = 0.72 + 0.34 * np.exp(-(((y01 - 0.50) / 0.30) ** 2))
    arr *= ramp[..., None]

    # 冷暖分离：暗部偏冷青、亮部偏暖 —— 灶火照到的地方暖，角落是夜里的冷石。
    t = np.clip((lum - 0.16) / 0.42, 0.0, 1.0)[..., None]
    cool = np.array([0.90, 0.99, 1.08], dtype=np.float32)
    warm = np.array([1.10, 0.99, 0.84], dtype=np.float32)
    arr *= cool * (1.0 - t) + warm * t

    # 中央暖光池 + 左上角斜进来的灶火。
    ax, ay = ARENA
    pool = np.exp(-(((xx - ax) / 340.0) ** 2 + ((yy - ay) / 430.0) ** 2) * 1.15)
    stove = np.exp(-(((xx - 70.0) / 430.0) ** 2 + ((yy - 120.0) / 520.0) ** 2))
    light = np.clip(1.0 * pool + 0.5 * stove, 0.0, 1.0)[..., None]

    # 光是「乘 + 加」：乘出来的是石面被照亮，加出来的是石面反光（亮处反光更强，砖缝保持暗）。
    arr *= 1.0 + light * np.array([0.78, 0.50, 0.20], dtype=np.float32)
    arr += light * (0.30 + 1.0 * lum[..., None]) * np.array([0.22, 0.125, 0.05], dtype=np.float32)

    # 石面高光：亮度高通里正的部分（石板凸起/棱边）在光里提一道暖白，让地面有「被照到」的起伏。
    blurred = np.asarray(
        Image.fromarray(np.clip(lum * 255.0, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(3))
    ).astype(np.float32) / 255.0
    ridge = np.clip(lum - blurred, 0.0, 1.0)[..., None]
    arr += ridge * light * np.array([0.85, 0.68, 0.42], dtype=np.float32)

    # 暗角：四角压成冷墨（不是纯黑），给中央光池一个落点。
    dx = (xx - PW / 2) / (PW / 2)
    dy = (yy - PH * 0.5) / (PH * 0.5)
    dist = np.clip(np.sqrt(dx * dx * 0.85 + dy * dy * 0.75), 0.0, 1.3) / 1.3
    vig = (1.0 - 0.74 * dist ** 1.6)[..., None]
    arr = arr * vig + (1.0 - vig) * np.array([0.020, 0.034, 0.045], dtype=np.float32)

    # 颗粒：同 seed 可复现，幅度很小，只为去掉大面积渐变的塑料感。
    rng = random.Random(SEED)
    noise = np.array([rng.randrange(-3, 4) for _ in range(PW * PH)], dtype=np.float32).reshape(PH, PW, 1)
    arr += noise / 255.0

    return Image.fromarray(np.clip(arr * 255.0, 0, 255).astype(np.uint8), "RGB")


def save_webp(canvas: Image.Image, path: pathlib.Path) -> int:
    path.parent.mkdir(parents=True, exist_ok=True)
    for quality in (90, 86, 82, 78):
        canvas.save(path, "WEBP", quality=quality, method=6)
        size = path.stat().st_size
        if size <= MAX_BYTES:
            return size
    raise SystemExit(f"{path.name} 压到 q78 仍有 {size // 1024} KB，超过 {MAX_BYTES // 1024} KB")


def main() -> None:
    canvas = grade(build_floor())
    size = save_webp(canvas, OUT)
    src = Image.open(SRC)
    print(f"[kitchen] {OUT.relative_to(ROOT)} {canvas.size} {size} bytes ({size / 1024:.1f} KB)")
    print(f"[kitchen] 源 {SRC.relative_to(ROOT)} {src.size} → 裁 ({CROP_X}, {CROP_Y}, "
          f"{CROP_X + CROP_W}, {CROP_Y + CROP_H}) ×{SCALE}（不镜像）")
    print(f"[kitchen] 光池中心 {ARENA}")


if __name__ == "__main__":
    main()
