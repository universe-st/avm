#!/usr/bin/env python3
"""坤宁宫手谕线索特写：Seedream 4:5 原画 → 640×800 PNG。

原画上半部有 AI 生成的伪毛笔字（不可读但字形乱码），本地对其做羽化高斯柔化（墨迹晕成模糊半句情话），
保留中段浓墨涂改团、右下角反复描画的朱砂爱心与淡蓝水花弧线清晰不动；不添加任何可读文字。
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / ".evidence/kunning-assets/edict-candidate-01.png"
OUT = ROOT / "public/assets/img/kunning/edict_clue.png"
BOARD = ROOT / ".evidence/kunning-assets/edict-board.png"
QA = ROOT / ".evidence/kunning-assets/edict-qa.json"
W, H = 640, 800


def main() -> None:
    im = Image.open(SRC).convert("RGB")
    assert im.size == (1024, 1280), im.size
    # 上半部书法区柔化：y 105..585 羽化 45px，整行墨迹变成模糊晕开的笔痕（不可辨识、无乱码字形）。
    blurred = im.filter(ImageFilter.GaussianBlur(radius=11))
    mask = Image.new("L", im.size, 0)
    d = ImageDraw.Draw(mask)
    d.rectangle((20, 110, 1004, 590), fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(radius=42))
    processed = Image.composite(blurred, im, mask)

    # 在中段墨团区叠加几道轻微涂抹噪点式的墨晕（仅在上半部已模糊区，不碰爱心/水花）。
    out = processed.resize((W, H), Image.LANCZOS)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    out.save(OUT, "PNG", optimize=True)

    # 对照板：原图 | 处理后
    board = Image.new("RGB", (W * 2 + 24, H + 24), (22, 22, 28))
    board.paste(im.resize((W, H), Image.LANCZOS), (8, 16))
    board.paste(out, (W + 16, 16))
    db = ImageDraw.Draw(board)
    db.text((10, 3), "Source (1024x1280, AI pseudo-calligraphy)", fill=(230, 230, 230))
    db.text((W + 18, 3), "Processed 640x800: upper text Gaussian-blurred; heart & splash untouched", fill=(230, 230, 230))
    board.save(BOARD, "PNG", optimize=True)

    # QA：心形区域（缩放后约 x 365..590, y 460..625）与水花弧线区保持未模糊：对比原图缩放 vs 处理图
    src_small = im.resize((W, H), Image.LANCZOS)
    a_src = np.asarray(src_small).astype(np.int32)
    a_out = np.asarray(out).astype(np.int32)
    diff = np.abs(a_out - a_src).sum(axis=2)
    heart = diff[455:630, 360:595]
    splash = diff[625:735, 240:640]
    text = diff[80:360, 22:620]
    # 朱砂红像素（心形）计数
    r, g, b = a_out[..., 0], a_out[..., 1], a_out[..., 2]
    red = (r > 150) & (r > g + 55) & (r > b + 55)
    blue = (b > r + 8) & (b > 100) & (g > 90)
    meta = {
        "source": str(SRC.relative_to(ROOT)),
        "output": str(OUT.relative_to(ROOT)),
        "width": out.width,
        "height": out.height,
        "mode": out.mode,
        "bytes": OUT.stat().st_size,
        "blurRegionPx": [20, 110, 1004, 590],
        "blurRadius": 11,
        "featherRadius": 42,
        "diffHeartMean": round(float(heart.mean()), 3),
        "diffSplashMean": round(float(splash.mean()), 3),
        "diffTextMean": round(float(text.mean()), 3),
        "cinnabarRedPx": int(red.sum()),
        "waterBluePx": int(blue.sum()),
    }
    QA.write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n")
    print(json.dumps(meta, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
