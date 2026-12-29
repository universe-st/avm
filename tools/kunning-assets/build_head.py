#!/usr/bin/env python3
"""蒋妃战斗头像：从正面静态图 heads 口径裁 128×128 RGBA 预裁透明圆（四周 6px 透明边）。"""
from __future__ import annotations

import importlib.util
import json
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "public/assets/img/character/kunning/jiangfei/jiangfei_down.png"
OUT = ROOT / "public/assets/img/character/battle/heads/head_jiangfei.png"
BOARD = ROOT / ".evidence/kunning-assets/head-preview.png"
QA = ROOT / ".evidence/kunning-assets/head-qa.json"
SIZE, CONTENT, MARGIN = 128, 116, 6
CROP_RATIO, HEAD_BAND = 0.40, 0.22


def load_heads_tool():
    import sys
    spec = importlib.util.spec_from_file_location("avm_make_battle_heads", ROOT / "tools/make-battle-heads.py")
    mod = importlib.util.module_from_spec(spec)
    assert spec and spec.loader
    sys.modules[spec.name] = mod
    spec.loader.exec_module(mod)
    return mod


def main() -> None:
    tool = load_heads_tool()
    image = Image.open(SRC).convert("RGBA")
    head, metrics = tool.crop_head(image, CROP_RATIO, HEAD_BAND)
    head = tool.square_with_padding(head)
    content = head.resize((CONTENT, CONTENT), Image.LANCZOS)
    out = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    out.paste(content, (MARGIN, MARGIN), content)
    alpha = out.getchannel("A")
    alpha = Image.composite(alpha, Image.new("L", alpha.size, 0), tool.circular_alpha(SIZE))
    out.putalpha(alpha)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    out.save(OUT, "PNG", optimize=True)

    import numpy as np
    a = np.asarray(out)[..., 3]
    corners = [int(a[0, 0]), int(a[0, -1]), int(a[-1, 0]), int(a[-1, -1])]
    # 四周 6px 透明边：alpha 在 6..121 之外为 0
    outer = np.concatenate([a[:MARGIN, :].ravel(), a[-MARGIN:, :].ravel(), a[:, :MARGIN].ravel(), a[:, -MARGIN:].ravel()])
    qa = {
        "source": str(SRC.relative_to(ROOT)),
        "output": str(OUT.relative_to(ROOT)),
        "width": out.width,
        "height": out.height,
        "mode": out.mode,
        "bytes": OUT.stat().st_size,
        "cropRatio": CROP_RATIO,
        "headBand": HEAD_BAND,
        **metrics,
        "cornerAlpha": corners,
        "outerMarginMaxAlpha": int(outer.max()),
        "opaquePx": int((a == 255).sum()),
        "transparentPx": int((a == 0).sum()),
        "pass": out.size == (128, 128) and corners == [0, 0, 0, 0] and int(outer.max()) == 0 and int((a > 0).sum()) > 5000,
    }
    QA.write_text(json.dumps(qa, ensure_ascii=False, indent=2) + "\n")

    # 预览板：头像放在深/浅/棋盘底，及放大版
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

    board = Image.new("RGB", (SIZE * 3 + 200 + 32, SIZE + 24), (20, 20, 26))
    for i, k in enumerate(["dark", "light", "checker"]):
        bg = make_bg(k)
        bg.alpha_composite(out)
        board.paste(bg.convert("RGB"), (8 + i * (SIZE + 6), 16))
    big = out.resize((SIZE * 2, SIZE * 2), Image.NEAREST)
    bg = Image.new("RGBA", big.size, (28, 26, 36, 255))
    bg.alpha_composite(big)
    board.paste(bg.convert("RGB").resize((SIZE, SIZE), Image.LANCZOS), (8 + 3 * (SIZE + 6) + 14, 16))
    d = ImageDraw.Draw(board)
    d.text((8, 3), "head_jiangfei.png 128x128 RGBA pre-cut circle, 6px margin", fill=(230, 230, 230))
    board.save(BOARD, "PNG", optimize=True)
    print(json.dumps(qa, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
