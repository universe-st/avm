#!/usr/bin/env python3
"""生成蒋妃行走素材层证据：新旧 8 向对照板 JPEG、站立 vs 行走对照板、8 向循环 GIF。"""
from __future__ import annotations

import argparse
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
DIRS = ["down", "down_left", "down_right", "left", "right", "up", "up_left", "up_right"]
FW, FH, N = 224, 400, 18


def walk_cell(path: Path, i: int, size=(112, 200), bg=(246, 244, 239, 255)) -> Image.Image:
    im = Image.open(path).convert("RGBA")
    c = im.crop((i * FW, 0, (i + 1) * FW, FH))
    base = Image.new("RGBA", (FW, FH), bg)
    base.alpha_composite(c)
    return base.convert("RGB").resize(size, Image.Resampling.LANCZOS)


def static_cell(path: Path, size=(112, 200), bg=(246, 244, 239, 255)) -> Image.Image:
    im = Image.open(path).convert("RGBA")
    # static 320×400，取中心 224 宽与行走帧同宽高比
    c = im.crop((48, 0, 48 + FW, FH))
    base = Image.new("RGBA", (FW, FH), bg)
    base.alpha_composite(c)
    return base.convert("RGB").resize(size, Image.Resampling.LANCZOS)


def frames_for_gif(path: Path, size=(112, 200), bg=(246, 244, 239, 255)) -> list[Image.Image]:
    return [walk_cell(path, i, size, bg) for i in range(N)]


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--before", type=Path, default=ROOT / ".evidence/jiangfei-walk/before")
    ap.add_argument("--new", type=Path, default=ROOT / "public/assets/img/character/kunning/jiangfei")
    ap.add_argument("--static", type=Path, default=ROOT / "public/assets/img/character/kunning/jiangfei")
    ap.add_argument("--out", type=Path, default=ROOT / ".evidence/jiangfei-walk")
    args = ap.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    cw, ch = 112, 200

    # 1) 新旧素材网格对照板 JPEG：每方向 6 帧旧 + 6 帧新
    for name, ds in [("board-old-vs-new-front.jpg", DIRS[:4]), ("board-old-vs-new-diag.jpg", DIRS[4:])]:
        w = 20 + 12 * cw + 24
        h = 24 + len(ds) * ch
        board = Image.new("RGB", (w, h), (255, 255, 255))
        dr = ImageDraw.Draw(board)
        for r, d in enumerate(ds):
            y = 24 + r * ch
            dr.text((2, y + 4), d, fill=(0, 0, 0))
            for j, idx in enumerate([0, 3, 6, 9, 12, 15]):
                board.paste(walk_cell(args.before / f"walk_{d}.webp", idx), (20 + j * cw, y))
                board.paste(walk_cell(args.new / f"walk_{d}.webp", idx), (20 + (6 + j) * cw, y))
            dr.text((20 + 5 * cw + 80, y + 4), "NEW →", fill=(0, 90, 0))
        board.save(args.out / name, quality=90)

    # 2) 站立 vs 行走对照板 JPEG：8 列方向 × 4 行（站立 + 行走 f0/f6/f12）
    w, h = 20 + 8 * cw, 24 + 4 * ch
    board = Image.new("RGB", (w, h), (255, 255, 255))
    dr = ImageDraw.Draw(board)
    for c, d in enumerate(DIRS):
        x = 20 + c * cw
        dr.text((x + 4, 4), d, fill=(0, 0, 0))
        board.paste(static_cell(args.static / f"jiangfei_{d}.png"), (x, 24))
        for r, idx in enumerate([0, 6, 12]):
            board.paste(walk_cell(args.new / f"walk_{d}.webp", idx), (x, 24 + (r + 1) * ch))
    board.save(args.out / "board-stand-vs-walk-new.jpg", quality=90)

    # 3) 8 向循环 GIF（旧 / 新）与新旧上下对照 GIF
    def make_grid(paths: list[Path], cols: int, gap=4, bg=(255, 255, 255)) -> list[Image.Image]:
        out = []
        for i in range(N):
            rows = (len(paths) + cols - 1) // cols
            im = Image.new("RGB", (cols * cw + (cols - 1) * gap, rows * ch + (rows - 1) * gap), bg)
            for k, p in enumerate(paths):
                im.paste(walk_cell(p, i), ((k % cols) * (cw + gap), (k // cols) * (ch + gap)))
            out.append(im)
        return out

    old_paths = [args.before / f"walk_{d}.webp" for d in DIRS]
    new_paths = [args.new / f"walk_{d}.webp" for d in DIRS]
    make_grid(old_paths, 4)[0].save(args.out / "walk-old-8dir.gif", save_all=True, append_images=make_grid(old_paths, 4)[1:], duration=95, loop=0, optimize=False)
    nf = make_grid(new_paths, 4)
    nf[0].save(args.out / "walk-new-8dir.gif", save_all=True, append_images=nf[1:], duration=95, loop=0, optimize=False)
    both = make_grid(old_paths + new_paths, 4)
    both[0].save(args.out / "walk-old-vs-new-8dir.gif", save_all=True, append_images=both[1:], duration=95, loop=0, optimize=False)
    print("written", [p.name for p in sorted(args.out.glob("*.gif")) + sorted(args.out.glob("board-*.jpg"))])


if __name__ == "__main__":
    main()
