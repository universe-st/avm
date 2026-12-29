#!/usr/bin/env python3
"""坤宁宫战斗舞台：Seedream 竖版原画 → 720×1280 WebP（调色 + 压暗 + 中央聚光 + 暗角）。

安全区：中央 560×560（x 80..640, y 600..1160），只做柔和的「舞台聚光」提亮/边缘压暗，
不添加任何人物、文字、图案或物件——该区域内原本只有宫砖地面（两侧边缘仅有水面/石栏的少量过渡）。
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / ".evidence/kunning-assets/stage-candidate-00.png"
OUT = ROOT / "public/assets/img/battle/ch01/kunning_court.webp"
PREVIEW = ROOT / ".evidence/kunning-assets/stage-preview.png"
SAFE_BOARD = ROOT / ".evidence/kunning-assets/stage-safe-zone.png"
QA = ROOT / ".evidence/kunning-assets/stage-qa.json"
W, H = 720, 1280
SAFE = (80, 600, 640, 1160)  # 560×560


def smoothstep(e0: float, e1: float, x: np.ndarray) -> np.ndarray:
    t = np.clip((x - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def main() -> None:
    im = Image.open(SRC).convert("RGB")
    assert im.size == (1440, 2560), im.size
    im = im.resize((W, H), Image.LANCZOS)
    arr = np.asarray(im).astype(np.float32) / 255.0

    # 1) 基础调色：略降饱和、轻微暖调、整体压暗到约 0.80，保留暖金粉霞光但让战斗角色更突出。
    lum = arr @ np.array([0.299, 0.587, 0.114], dtype=np.float32)
    sat = 0.90
    arr = lum[..., None] + (arr - lum[..., None]) * sat
    arr[..., 0] *= 1.025
    arr[..., 2] *= 0.975
    arr *= 0.80

    # 2) 柔和暗角（以画面中上部为亮心）。
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    cx, cy = W * 0.5, H * 0.52
    rx, ry = W * 0.72, H * 0.74
    d = np.sqrt(((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2)
    vig = 1.0 - 0.24 * smoothstep(0.45, 1.15, d)
    arr *= vig[..., None]

    # 3) 中央 560×560 安全区舞台聚光：只在 y 520..1240 的走廊带内、安全区外侧柔化压暗 14%，
    #    使两侧池水/花盆/石栏后退；安全区内部保持原始亮度（干净低对比，可放站位）。
    x0, y0, x1, y1 = SAFE
    inset = 46.0
    # 矩形内缩的有符号距离（内部为负）
    dx = np.maximum(x0 + inset - xx, xx - (x1 - inset))
    dy = np.maximum(y0 + inset - yy, yy - (y1 - inset))
    outside_rect = smoothstep(-8.0, 54.0, np.maximum(dx, dy))
    band = smoothstep(430.0, 560.0, yy) * (1.0 - smoothstep(1210.0, 1275.0, yy))
    dim = 1.0 - 0.17 * outside_rect * band
    arr *= dim[..., None]

    # 4) 顶部/底部轻微压边，与既有 cining_court 的舞台边缘观感统一。
    edge_y = smoothstep(0.0, 90.0, yy) * (1.0 - smoothstep(H - 110.0, H, yy))
    arr *= (0.90 + 0.10 * edge_y)[..., None]

    arr = np.clip(arr, 0.0, 1.0)
    out = Image.fromarray((arr * 255.0 + 0.5).astype(np.uint8), "RGB")
    OUT.parent.mkdir(parents=True, exist_ok=True)
    out.save(OUT, "WEBP", quality=92, method=6)
    out.save(PREVIEW, "PNG", optimize=True)

    # 调试：安全区框叠加预览
    dbg = out.copy()
    d2 = ImageDraw.Draw(dbg)
    d2.rectangle((x0, y0, x1 - 1, y1 - 1), outline=(255, 230, 120), width=3)
    dbg.save(SAFE_BOARD, "PNG", optimize=True)

    lum_out = (np.asarray(out).astype(np.float32) @ np.array([0.299, 0.587, 0.114], dtype=np.float32)) / 255.0
    safe_lum = lum_out[y0:y1, x0:x1]
    # 高频能量（相邻像素亮度差）作为「干净程度」的量化参考
    gx = np.abs(np.diff(safe_lum, axis=1))
    gy = np.abs(np.diff(safe_lum, axis=0))
    meta = {
        "source": str(SRC.relative_to(ROOT)),
        "output": str(OUT.relative_to(ROOT)),
        "width": out.width,
        "height": out.height,
        "mode": out.mode,
        "bytes": OUT.stat().st_size,
        "safeZone": {"x": x0, "y": y0, "w": x1 - x0, "h": y1 - y0},
        "grade": {"saturation": sat, "brightness": 0.80, "vignette": 0.24, "safeZoneOutsideDim": 0.17},
        "safeZoneLumaMean": round(float(safe_lum.mean()), 3),
        "safeZoneLumaStd": round(float(safe_lum.std()), 3),
        "safeZoneHighFreqMeanGrad": round(float((gx.mean() + gy.mean()) / 2), 4),
        "wholeImageLumaMean": round(float(lum_out.mean()), 3),
    }
    QA.write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n")
    print(json.dumps(meta, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
