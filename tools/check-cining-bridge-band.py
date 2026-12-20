#!/usr/bin/env python3
"""测量慈宁宫半桥贴图（bridge.webp）的栏杆内沿，给碰撞安全带做像素护栏。

输出 JSON（最后一行）：source 尺寸、上栏基座底沿暗缝行、下侧望柱顶最高行、
中间非栏杆区是否确实是石面纹理。仅只读解码，不改素材。

用法：python3 tools/check-cining-bridge-band.py [--json]
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
IMAGE = ROOT / "public/assets/img/map/ch01/cining/puzzle/bridge.webp"


def measure() -> dict:
    im = Image.open(IMAGE).convert("RGB")
    width, height = im.size
    a = np.asarray(im, dtype=np.float64)
    lum = 0.299 * a[..., 0] + 0.587 * a[..., 1] + 0.114 * a[..., 2]
    mid = lum[:, 250:1094]
    row_mean = mid.mean(axis=1)

    # 上侧石栏：基座底沿是一条横贯的暗缝；在 100..160 找最暗的一行。
    top_search = row_mean[100:161]
    top_seam_row = int(np.argmin(top_search) + 100)

    # 下侧石栏：以桥面中段（row 435）为基准，找第一行出现足够多「明显变亮」的望柱像素。
    base = lum[435, 100:1244]
    finial_top_row = None
    for y in range(436, 480):
        bright = int(((lum[y, 100:1244] - base) > 25).sum())
        if bright >= 20:
            finial_top_row = y
            break

    # 两栏之间的石面：中间带（source y 180..400）应有纹理起伏，而不是透明/纯色。
    deck_mid = mid[180:401]
    failures: list[str] = []
    if (width, height) != (1344, 576):
        failures.append(f"bridge.webp 尺寸应为 1344×576，实际 {width}×{height}")
    if top_seam_row < 120 or top_seam_row > 150:
        failures.append(f"上栏底沿暗缝行异常：{top_seam_row}")
    if finial_top_row is None:
        failures.append("未测到下侧望柱顶行")
    if float(deck_mid.std()) < 8.0:
        failures.append(f"桥面中段疑似平涂/透明：std={float(deck_mid.std()):.2f}")

    return {
        "ok": not failures,
        "file": str(IMAGE.relative_to(ROOT)),
        "width": width,
        "height": height,
        "topSeamRow": top_seam_row,
        "finialTopRow": finial_top_row,
        "deckMidStd": round(float(deck_mid.std()), 3),
        "failures": failures,
    }


def main() -> int:
    result = measure()
    if "--json" in sys.argv:
        print(json.dumps(result, ensure_ascii=False))
    else:
        print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0 if result["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main())