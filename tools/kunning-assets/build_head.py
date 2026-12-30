#!/usr/bin/env python3
"""蒋妃战斗头像：从正面静态图裁「头顶到下巴略下」→ 128×128 RGBA 预裁透明圆（四周 6px 透明边）。

2026-12-30 正常比例重校准：支持 --src/--out/--crop-ratio/--head-band/--board/--qa 参数；
新蒋妃为非 Q 版（头高约 73px / 371），默认 CROP_RATIO 由 0.40（148px 方框，Q 版用）收紧到 0.28（约 104px 方框）。
"""
from __future__ import annotations

import argparse
import importlib.util
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
SIZE, CONTENT, MARGIN = 128, 116, 6


def load_heads_tool():
    spec = importlib.util.spec_from_file_location("avm_make_battle_heads", ROOT / "tools/make-battle-heads.py")
    mod = importlib.util.module_from_spec(spec)
    assert spec and spec.loader
    sys.modules[spec.name] = mod
    spec.loader.exec_module(mod)
    return mod


def build_head(src: Path, out: Path, crop_ratio: float, head_band: float, board_path: Path | None = None) -> dict:
    tool = load_heads_tool()
    image = Image.open(src).convert("RGBA")
    head, metrics = tool.crop_head(image, crop_ratio, head_band)
    head = tool.square_with_padding(head)
    content = head.resize((CONTENT, CONTENT), Image.LANCZOS)
    out_im = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    out_im.paste(content, (MARGIN, MARGIN), content)
    alpha = out_im.getchannel("A")
    alpha = Image.composite(alpha, Image.new("L", alpha.size, 0), tool.circular_alpha(SIZE))
    out_im.putalpha(alpha)
    out.parent.mkdir(parents=True, exist_ok=True)
    out_im.save(out, "PNG", optimize=True)

    a = np.asarray(out_im)[..., 3]
    corners = [int(a[0, 0]), int(a[0, -1]), int(a[-1, 0]), int(a[-1, -1])]
    outer = np.concatenate([a[:MARGIN, :].ravel(), a[-MARGIN:, :].ravel(), a[:, :MARGIN].ravel(), a[:, -MARGIN:].ravel()])
    qa = {
        "source": str(src), "output": str(out), "width": out_im.width, "height": out_im.height, "mode": out_im.mode,
        "bytes": out.stat().st_size, "cropRatio": crop_ratio, "headBand": head_band, **metrics,
        "cornerAlpha": corners, "outerMarginMaxAlpha": int(outer.max()),
        "opaquePx": int((a == 255).sum()), "transparentPx": int((a == 0).sum()),
        "pass": out_im.size == (128, 128) and corners == [0, 0, 0, 0] and int(outer.max()) == 0 and int((a > 0).sum()) > 5000,
    }

    if board_path is not None:
        def make_bg(kind: str) -> Image.Image:
            if kind == "dark":
                return Image.new("RGBA", (SIZE, SIZE), (28, 26, 36, 255))
            if kind == "light":
                return Image.new("RGBA", (SIZE, SIZE), (240, 236, 224, 255))
            b = Image.new("RGB", (SIZE, SIZE), (200, 200, 200))
            px = b.load()
            for y in range(SIZE):
                for x in range(SIZE):
                    px[x, y] = (190, 190, 190) if ((x // 8 + y // 8) % 2) else (232, 232, 232)
            return b.convert("RGBA")

        # 与现有头像并排比对尺寸档位（若存在）
        peers = []
        for nm in ["head_zhou.png", "head_eunuch.png", "head_guard.png"]:
            pp = out.parent / nm
            if pp.exists():
                peers.append((nm, Image.open(pp).convert("RGBA")))

        board = Image.new("RGB", (SIZE * 3 + 420, SIZE * 2 + 56), (20, 20, 26))
        d = ImageDraw.Draw(board)
        d.text((8, 4), f"head_jiangfei 128x128 crop_ratio={crop_ratio} side={metrics['crop_side']} headBand={head_band}", fill=(230, 230, 230))
        for i, k in enumerate(["dark", "light", "checker"]):
            bg = make_bg(k)
            bg.alpha_composite(out_im)
            board.paste(bg.convert("RGB"), (8 + i * (SIZE + 6), 22))
        for j, (nm, pim) in enumerate(peers[:3]):
            bg = Image.new("RGBA", (SIZE, SIZE), (38, 40, 52, 255))
            bg.alpha_composite(pim)
            board.paste(bg.convert("RGB"), (8 + j * (SIZE + 6), SIZE + 46))
            d.text((8 + j * (SIZE + 6), SIZE + 28), nm, fill=(210, 210, 180))
        # 同伴 + 新蒋妃一行对比
        all_row = [(nm, pim) for nm, pim in peers] + [("jiangfei(new)", out_im)]
        for j, (nm, pim) in enumerate(all_row):
            bg = Image.new("RGBA", (SIZE, SIZE), (38, 40, 52, 255))
            bg.alpha_composite(pim)
            x = 410 + (j % 4) * (SIZE + 4)
            y = 22 + (j // 4) * (SIZE + 22)
            if x + SIZE < board.width:
                board.paste(bg.convert("RGB"), (x, y))
                d.text((x, y - 14), nm[:14], fill=(230, 220, 160))
        board_path.parent.mkdir(parents=True, exist_ok=True)
        board.save(board_path, "PNG", optimize=True)
    return qa


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", type=Path, default=ROOT / "public/assets/img/character/kunning/jiangfei/jiangfei_down.png")
    ap.add_argument("--out", type=Path, default=ROOT / "public/assets/img/character/battle/heads/head_jiangfei.png")
    ap.add_argument("--crop-ratio", type=float, default=0.24)
    ap.add_argument("--head-band", type=float, default=0.22)
    ap.add_argument("--board", type=Path, default=None)
    ap.add_argument("--qa", type=Path, default=None)
    args = ap.parse_args()
    qa = build_head(args.src.resolve(), args.out.resolve(), args.crop_ratio, args.head_band, args.board.resolve() if args.board else None)
    if args.qa:
        args.qa.parent.mkdir(parents=True, exist_ok=True)
        args.qa.write_text(json.dumps(qa, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(qa, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
