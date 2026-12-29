#!/usr/bin/env python3
"""蒋妃八向静态素材质检 + 并排联络板（preview-jiangfei-sprites 的一部分，之后会叠加行走/攻击条）。"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
DIR = ROOT / "public/assets/img/character/kunning/jiangfei"
DIRS = ["down", "up", "left", "right", "down_left", "down_right", "up_left", "up_right"]
OUT_QA = ROOT / ".evidence/kunning-assets/jiangfei-static-qa.json"
OUT_BOARD = ROOT / ".evidence/kunning-assets/static-board.png"


def inspect(path: Path) -> dict:
    im = Image.open(path).convert("RGBA")
    a = np.asarray(im).astype(np.int32)
    alpha = a[..., 3]
    ys, xs = np.where(alpha >= 8)
    box = [int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1]
    rgb = a[..., :3]
    semi = (alpha > 0) & (alpha <= 128)
    green_excess = np.maximum(0, rgb[..., 1] - np.maximum(rgb[..., 0], rgb[..., 2]))
    edge_green_p95 = float(np.percentile(green_excess[semi], 95)) if semi.any() else 0.0
    green_dominant = int(((rgb[..., 1] > rgb[..., 0] + 40) & (rgb[..., 1] > rgb[..., 2] + 40) & (alpha > 0)).sum())
    border_alpha = [
        int(alpha[0, :].max()),
        int(alpha[-1, :].max()),
        int(alpha[:, 0].max()),
        int(alpha[:, -1].max()),
    ]
    return {
        "file": str(path.relative_to(ROOT)),
        "width": im.width,
        "height": im.height,
        "mode": im.mode,
        "bytes": path.stat().st_size,
        "bbox": box,
        "w": box[2] - box[0],
        "h": box[3] - box[1],
        "bottom": box[3],
        "top": box[1],
        "cx": round((box[0] + box[2]) / 2, 1),
        "marginLeft": box[0],
        "marginRight": im.width - box[2],
        "marginTop": box[1],
        "marginBottom": im.height - box[3],
        "cornerAlpha": [int(alpha[0, 0]), int(alpha[0, -1]), int(alpha[-1, 0]), int(alpha[-1, -1])],
        "borderMaxAlpha": border_alpha,
        "greenDominantPx": green_dominant,
        "edgeGreenP95": round(edge_green_p95, 1),
    }


def main() -> None:
    rows = {d: inspect(DIR / f"jiangfei_{d}.png") for d in DIRS}
    ok = all(
        r["height"] == 400
        and r["width"] == 320
        and r["h"] == 371
        and r["bottom"] == 394
        and r["marginLeft"] >= 2
        and r["marginRight"] >= 2
        and r["marginTop"] >= 2
        and r["marginBottom"] >= 2
        and max(r["borderMaxAlpha"]) == 0
        and r["greenDominantPx"] == 0
        for r in rows.values()
    )
    qa = {"frameWidth": 320, "frameHeight": 400, "targetFigureHeight": 371, "targetBottom": 394, "pass": ok, "directions": rows}
    OUT_QA.write_text(json.dumps(qa, ensure_ascii=False, indent=2) + "\n")

    # 静态并排板（深色底 + 脚底/高度参考线）
    tw, th = 320, 400
    board = Image.new("RGBA", (tw * 4, (th + 26) * 2 + 12), (22, 24, 32, 255))
    d = ImageDraw.Draw(board)
    labels = {"down": "down 正南", "up": "up 正北(back)", "left": "left 西", "right": "right 东", "down_left": "down_left 西南", "down_right": "down_right 东南", "up_left": "up_left 西北", "up_right": "up_right 东北"}
    for i, name in enumerate(DIRS):
        im = Image.open(DIR / f"jiangfei_{name}.png").convert("RGBA")
        col, row = i % 4, i // 4
        x, y = col * tw, row * (th + 26) + 26
        d.text((x + 8, y - 20), f"{labels[name]}  h={rows[name]['h']} bottom={rows[name]['bottom']}", fill=(235, 215, 150, 255))
        d.rectangle((x, y, x + tw - 1, y + th - 1), outline=(70, 76, 96, 255))
        board.alpha_composite(im, (x, y))
        d.line((x, y + 394, x + tw - 1, y + 394), fill=(90, 220, 140, 120))
        d.line((x + tw // 2, y + 10, x + tw // 2, y + 394), fill=(90, 140, 220, 80))
    board.convert("RGB").save(OUT_BOARD, "PNG", optimize=True)
    print(json.dumps({"pass": ok, "minMarginL": min(r["marginLeft"] for r in rows.values()), "minMarginR": min(r["marginRight"] for r in rows.values()), "heights": [r["h"] for r in rows.values()], "bottoms": [r["bottom"] for r in rows.values()]}, ensure_ascii=False))


if __name__ == "__main__":
    main()
