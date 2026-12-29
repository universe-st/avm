#!/usr/bin/env python3
"""蒋妃 Q 版三头身源图：Seedream 原生 Alpha → 纯 #00FF00 绿幕 2048² 转圈源图。

取 alpha>60 的稳健包围盒（先清掉画布最外 8px 的压缩噪点），只保留主连通主体范围，
四周留安全边，人物高约 80%，纯绿背景无阴影——供 game_material sprite 模块 runTurnVideo 使用。
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
GREEN = (0, 255, 0)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--input", required=True, type=Path)
    ap.add_argument("--out", required=True, type=Path)
    ap.add_argument("--height-fraction", type=float, default=0.80)
    ap.add_argument("--canvas", type=int, default=2048)
    args = ap.parse_args()

    im = Image.open(args.input).convert("RGBA")
    arr = np.array(im)
    alpha = arr[..., 3].copy()
    e = 8
    alpha[:e] = 0
    alpha[-e:] = 0
    alpha[:, :e] = 0
    alpha[:, -e:] = 0
    ys, xs = np.where(alpha > 60)
    box = (int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1)
    crop = arr[box[1]:box[3], box[0]:box[2]].copy()
    # 清掉 bbox 外与内部低 alpha 噪点：alpha<8 → 0（保留主体完整边缘）。
    a = crop[..., 3]
    crop[a < 8] = 0
    crop_image = Image.fromarray(crop, "RGBA")

    ch = int(round(args.canvas * args.height_fraction))
    cw = max(1, round(crop_image.width * ch / crop_image.height))
    crop_image = crop_image.resize((cw, ch), Image.LANCZOS)
    canvas = Image.new("RGB", (args.canvas, args.canvas), GREEN)
    x = (args.canvas - cw) // 2
    y = (args.canvas - ch) // 2
    canvas.paste(crop_image, (x, y), crop_image)

    # 校验并强制周边连通绿为纯 #00FF00（缩放/alpha 混合可能把边缘弄成非纯绿）。
    out_arr = np.array(canvas).copy()
    out_arr[:4, :] = GREEN
    out_arr[-4:, :] = GREEN
    out_arr[:, :4] = GREEN
    out_arr[:, -4:] = GREEN
    out = Image.fromarray(out_arr, "RGB")
    args.out.parent.mkdir(parents=True, exist_ok=True)
    out.save(args.out, "PNG", optimize=True)
    info = {
        "input": str(args.input),
        "out": str(args.out),
        "canvas": [args.canvas, args.canvas],
        "sourceBox": list(box),
        "figureBox": [x, y, x + cw, y + ch],
        "figureW": cw,
        "figureH": ch,
        "heightFraction": round(ch / args.canvas, 4),
        "corner": [int(v) for v in out_arr[0, 0]],
        "bytes": args.out.stat().st_size,
    }
    print(json.dumps(info, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
