#!/usr/bin/env python3
"""把「游戏素材大师」出的蒋妃原生 Alpha 半身图裁成游戏内立绘规格。

输出：720×900、8bit RGBA、透明底 PNG（`img.char.portrait.jiangfei`）。
口径与 `tools/make-eunuch-portrait.py` / `tools/make-palace-portrait.py` 同一套：
1. 只做「按 alpha≥8 裁边 + LANCZOS 等比缩放 + 居中 + 顶部对齐」，不重绘、不调色、不抠像；
2. 左右各至少留 `--margin-x`（默认 24）px 透明边；
3. 内容高度上限 `--max-content-h`（默认 888），纵向尽量撑满；
4. 保留原生 Alpha，四角必须全透明。

用法：
  python3 tools/make-jiangfei-portrait.py \
    --input .evidence/kunning-assets/portrait-candidate-00.png \
    --output public/assets/img/character/ch01/portrait_jiangfei.png \
    --qa-json .evidence/kunning-assets/portrait-qa.json
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from PIL import Image
import numpy as np

CANVAS_W = 720
CANVAS_H = 900
ALPHA_CUTOFF = 8
DEFAULT_MARGIN_X = 24
DEFAULT_MAX_CONTENT_H = 888


def content_bbox(image: Image.Image, cutoff: int = ALPHA_CUTOFF) -> tuple[int, int, int, int]:
    alpha = image.split()[3].point(lambda value: 255 if value >= cutoff else 0)
    box = alpha.getbbox()
    if box is None:
        raise SystemExit("输入图全透明：没有可裁的内容")
    return box


def fit_to_canvas(image: Image.Image, margin_x: int, max_content_h: int) -> Image.Image:
    left, top, right, bottom = content_bbox(image)
    content = image.crop((left, top, right, bottom))
    usable_w = CANVAS_W - margin_x * 2
    usable_h = min(CANVAS_H, max_content_h)

    scale = min(usable_w / content.width, usable_h / content.height)
    width = max(1, round(content.width * scale))
    height = max(1, round(content.height * scale))
    # 先把源图全透明区残留的 RGB 归零再缩放，避免透明区里的白色/杂色被 LANCZOS 混进轮廓形成淡白边
    # （Seedream 原生 Alpha 图的透明像素常带 RGB=(255,255,255)）。
    raw = np.array(content)
    raw[raw[:, :, 3] < ALPHA_CUTOFF] = 0
    content = Image.fromarray(raw, mode="RGBA")
    content = content.resize((width, height), Image.LANCZOS)
    # 清掉 LANCZOS 在不可见 alpha<8 区域的振铃，并把全透明像素 RGB 归零。
    resized = np.array(content)
    alpha = resized[:, :, 3]
    # 不可见低 alpha（≤64）的近白像素是 LANCZOS 边缘过冲/白边残噪：直接清掉，不动不透明/中高 alpha 的珍珠高光。
    halo = (alpha > 0) & (alpha <= 64) & (resized[:, :, 0] > 225) & (resized[:, :, 1] > 225) & (resized[:, :, 2] > 225)
    resized[halo] = 0
    alpha = resized[:, :, 3]
    resized[alpha < ALPHA_CUTOFF] = 0
    resized[resized[:, :, 3] == 0, :3] = 0
    content = Image.fromarray(resized, mode="RGBA")

    canvas = Image.new("RGBA", (CANVAS_W, CANVAS_H), (0, 0, 0, 0))
    x = (CANVAS_W - width) // 2
    canvas.alpha_composite(content, (x, 0))
    return canvas


def inspect_portrait(image: Image.Image, cutoff: int = ALPHA_CUTOFF) -> dict:
    rgba = image.convert("RGBA")
    pixels = np.asarray(rgba).astype(np.int32)
    alpha = pixels[:, :, 3]
    left, top, right, bottom = content_bbox(rgba, cutoff)
    semi = (alpha > 0) & (alpha < 255)
    low = (alpha > 0) & (alpha <= 64)
    rgb_low = pixels[low][:, :3] if low.any() else np.zeros((0, 3), dtype=np.int32)
    white_low = int(((rgb_low[:, 0] > 235) & (rgb_low[:, 1] > 235) & (rgb_low[:, 2] > 235)).sum())
    green_dominant = int(
        ((pixels[:, :, 1] > pixels[:, :, 0] + 40) & (pixels[:, :, 1] > pixels[:, :, 2] + 40) & (alpha > 0)).sum()
    )
    edge_green = int(
        ((pixels[:, :, 1] > pixels[:, :, 0] + 40) & (pixels[:, :, 1] > pixels[:, :, 2] + 40) & (alpha > 0) & (alpha <= 64)).sum()
    )
    return {
        "width": rgba.width,
        "height": rgba.height,
        "mode": rgba.mode,
        "bitDepth": 8,
        "corners_alpha": [
            int(alpha[0, 0]),
            int(alpha[0, rgba.width - 1]),
            int(alpha[rgba.height - 1, 0]),
            int(alpha[rgba.height - 1, rgba.width - 1]),
        ],
        "bbox": [left, top, right, bottom],
        "content_width": right - left,
        "content_height": bottom - top,
        "margin_left": left,
        "margin_right": rgba.width - right,
        "margin_top": top,
        "margin_bottom": rgba.height - bottom,
        "transparent_px": int((alpha == 0).sum()),
        "opaque_px": int((alpha == 255).sum()),
        "semi_px": int(semi.sum()),
        "low_alpha_white_px": white_low,
        "green_dominant_px": green_dominant,
        "edge_green_dominant_px": edge_green,
        "min_nonzero_alpha": int(alpha[alpha > 0].min()) if (alpha > 0).any() else 0,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="生成 720×900 透明底蒋妃半身立绘")
    parser.add_argument("--input", required=True, type=Path, help="Seedream 5.5 原生 Alpha RGBA PNG")
    parser.add_argument("--output", required=True, type=Path, help="输出的 720×900 PNG")
    parser.add_argument("--margin-x", type=int, default=DEFAULT_MARGIN_X, help="左右最小透明留边（默认 24）")
    parser.add_argument("--max-content-h", type=int, default=DEFAULT_MAX_CONTENT_H, help="内容高度上限（默认 888）")
    parser.add_argument("--qa-json", type=Path, default=None, help="质检 JSON 输出路径")
    args = parser.parse_args()

    source = Image.open(args.input).convert("RGBA")
    portrait = fit_to_canvas(source, args.margin_x, args.max_content_h)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    portrait.save(args.output, optimize=True)

    metrics = inspect_portrait(portrait)
    metrics["file"] = str(args.output)
    metrics["bytes"] = args.output.stat().st_size
    metrics["source"] = str(args.input)
    metrics["alpha_cutoff"] = ALPHA_CUTOFF
    metrics["pass"] = (
        metrics["width"] == 720
        and metrics["height"] == 900
        and metrics["mode"] == "RGBA"
        and metrics["corners_alpha"] == [0, 0, 0, 0]
        and metrics["margin_left"] >= args.margin_x
        and metrics["margin_right"] >= args.margin_x
        and metrics["content_height"] <= args.max_content_h
        and metrics["green_dominant_px"] == 0
        and metrics["edge_green_dominant_px"] == 0
        and metrics["low_alpha_white_px"] == 0
    )
    print(json.dumps(metrics, ensure_ascii=False, indent=2))
    if args.qa_json is not None:
        args.qa_json.parent.mkdir(parents=True, exist_ok=True)
        args.qa_json.write_text(json.dumps(metrics, ensure_ascii=False, indent=2) + "\n")
    if not metrics["pass"]:
        raise SystemExit("立绘质检未通过")


if __name__ == "__main__":
    main()
