#!/usr/bin/env python3
"""由 verify-live.mjs 的 report.json + 逐帧 390×844 DPR2 截屏生成实机 GIF 与对照板。"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

from PIL import Image, ImageDraw

DIRS = ["down", "up", "left", "right", "down_left", "down_right", "up_left", "up_right"]
CW, CH = 150, 225


def crop_css(img: Image.Image, box: dict, pad: int = 18, dpr: int = 2) -> Image.Image:
    x0 = max(0, int(round((box["x0"] - pad) * dpr)))
    y0 = max(0, int(round((box["y0"] - pad) * dpr)))
    x1 = min(img.width, int(round((box["x1"] + pad) * dpr)))
    y1 = min(img.height, int(round((box["y1"] + pad) * dpr)))
    return img.crop((x0, y0, x1, y1))


def fit(img: Image.Image, size=(CW, CH)) -> Image.Image:
    # 保持比例 contain 到统一单元格（背景用浅米色）
    bg = Image.new("RGB", size, (246, 244, 239))
    r = min(size[0] / img.width, size[1] / img.height)
    w, h = max(1, round(img.width * r)), max(1, round(img.height * r))
    im = img.convert("RGB").resize((w, h), Image.Resampling.LANCZOS)
    bg.paste(im, ((size[0] - w) // 2, (size[1] - h) // 2))
    return bg


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--live", type=Path, default=Path(__file__).resolve().parents[2] / ".evidence/jiangfei-walk/live")
    args = ap.parse_args()
    live = args.live
    rep = json.loads((live / "report.json").read_text())

    cells = {d: [] for d in DIRS}
    stands = {}
    for d in DIRS:
        rec = rep["readings"]["dirs"][d]
        stand_img = Image.open(live / f"live-stand-{d}.jpg").convert("RGB")
        stands[d] = fit(crop_css(stand_img, rec["stand"]["crop"], pad=22))
        for fr in rec["frames"]:
            img = Image.open(fr["file"]).convert("RGB")
            cells[d].append(fit(crop_css(img, fr["snap"]["crop"], pad=22)))
        cells[d][0].save(live / f"live-walk-{d}.gif", save_all=True, append_images=cells[d][1:], duration=110, loop=0, optimize=False)

    # 8 向实机循环 GIF：4×2 网格
    def composite(frame_idx: int, with_labels: bool = True) -> Image.Image:
        gap = 6
        im = Image.new("RGB", (4 * CW + 3 * gap, 2 * CH + gap + (18 if with_labels else 0)), (255, 255, 255))
        dr = ImageDraw.Draw(im)
        for k, d in enumerate(DIRS):
            x = (k % 4) * (CW + gap)
            y = (k // 4) * (CH + gap) + (18 if with_labels else 0)
            im.paste(cells[d][frame_idx], (x, y))
            if with_labels:
                dr.text((x + 4, (k // 4) * (CH + gap) + 3), d, fill=(0, 0, 0))
        return im

    frames = [composite(i) for i in range(len(cells[DIRS[0]]))]
    frames[0].save(live / "live-walk-8dir.gif", save_all=True, append_images=frames[1:], duration=110, loop=0, optimize=False)

    # 实机站立 vs 行走对照板 JPEG：8 列 × 2 行
    gap = 6
    board = Image.new("RGB", (8 * CW + 7 * gap, 2 * CH + gap + 20), (255, 255, 255))
    dr = ImageDraw.Draw(board)
    for c, d in enumerate(DIRS):
        x = c * (CW + gap)
        dr.text((x + 4, 3), d, fill=(0, 0, 0))
        board.paste(stands[d], (x, 20))
        board.paste(cells[d][min(3, len(cells[d]) - 1)], (x, 20 + CH + gap))
    dr.text((4, 20 + CH // 2), "STAND / WALK", fill=(0, 0, 0))
    board.save(live / "live-board-stand-vs-walk.jpg", quality=90)

    # 全页 390×844 行走关键截图对照（4×2）
    tw, th = 195, 422
    full = Image.new("RGB", (4 * tw + 3 * 6, 2 * th + 6 + 18), (255, 255, 255))
    dr = ImageDraw.Draw(full)
    for k, d in enumerate(DIRS):
        im = Image.open(live / f"live-full-walk-{d}.jpg").convert("RGB").resize((tw, th), Image.Resampling.LANCZOS)
        x = (k % 4) * (tw + 6)
        y = (k // 4) * (th + 6) + 18
        full.paste(im, (x, y))
        dr.text((x + 4, (k // 4) * (th + 6) + 3), f"walk {d} 390x844@2x", fill=(0, 0, 0))
    full.save(live / "live-board-full-walk-390x844.jpg", quality=88)
    print("written live evidence:", sorted(p.name for p in live.glob("live-*.gif")) + sorted(p.name for p in live.glob("live-board-*.jpg")))


if __name__ == "__main__":
    main()
