#!/usr/bin/env python3
"""把「游戏素材大师」出的慈宁宫太监原生 Alpha 半身图裁成游戏内立绘规格。

输出：720×900、8bit RGBA、透明底 PNG（`img.char.portrait.eunuch`）。

口径（与 `tools/make-palace-portrait.py` 同一套立绘几何）：
1. 只做「按 alpha 裁边 + 等比缩放 + 居中 + 顶部对齐」，不重绘、不调色、不抠像；
2. 左右各至少留 `--margin-x`（默认 24）px 透明边，避免贴屏幕右侧时帽子/肩线被硬切；
3. 内容高度上限 `--max-content-h`（默认 888，留 12px 底部透明），纵向尽量撑满；
4. 保留原生 Alpha（非预乘、8bit），四角必须全透明。

用法：
  python3 tools/make-eunuch-portrait.py \
    --input ~/.dsh/game-material-master/image-jobs/<job>/out/img-01.png \
    --output public/assets/img/character/ch01/portrait_eunuch.png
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
    """按 alpha 求内容包围盒（右下开区间）。"""
    alpha = image.split()[3].point(lambda value: 255 if value >= cutoff else 0)
    box = alpha.getbbox()
    if box is None:
        raise SystemExit("输入图全透明：没有可裁的内容")
    return box


def fit_to_canvas(image: Image.Image, margin_x: int, max_content_h: int) -> Image.Image:
    """等比缩放到 720×900 画布：宽度/高度上限取更紧的一端，居中后顶部对齐。"""
    left, top, right, bottom = content_bbox(image)
    content = image.crop((left, top, right, bottom))
    usable_w = CANVAS_W - margin_x * 2
    usable_h = min(CANVAS_H, max_content_h)

    scale = min(usable_w / content.width, usable_h / content.height)
    width = max(1, round(content.width * scale))
    height = max(1, round(content.height * scale))
    content = content.resize((width, height), Image.LANCZOS)
    # LANCZOS 对 RGBA 独立重采样会在轮廓外留下 alpha 1–7 的振铃（RGB 偶尔出现纯绿/纯白过冲），
    # 远低于 bbox 口径的 ALPHA_CUTOFF=8；这里把这些不可见的残噪清零，并把全透明像素 RGB 归零，
    # 其余像素（alpha≥8）的原生 Alpha 与颜色一个不动。
    resized = np.array(content)
    alpha = resized[:, :, 3]
    resized[alpha < ALPHA_CUTOFF] = 0
    resized[resized[:, :, 3] == 0, :3] = 0
    content = Image.fromarray(resized, mode="RGBA")

    canvas = Image.new("RGBA", (CANVAS_W, CANVAS_H), (0, 0, 0, 0))
    x = (CANVAS_W - width) // 2
    canvas.alpha_composite(content, (x, 0))
    return canvas


def inspect_portrait(image: Image.Image, cutoff: int = ALPHA_CUTOFF) -> dict:
    """透明底质检：尺寸 / 四角 / 包围盒 / 左右留边 / 白边绿边。"""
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
    parser = argparse.ArgumentParser(description="生成 720×900 透明底慈宁宫太监半身立绘")
    parser.add_argument("--input", required=True, type=Path, help="Seedream 5.5 原生 Alpha RGBA PNG")
    parser.add_argument("--output", required=True, type=Path, help="输出的 720×900 PNG")
    parser.add_argument("--margin-x", type=int, default=DEFAULT_MARGIN_X, help="左右最小透明留边（默认 24）")
    parser.add_argument("--max-content-h", type=int, default=DEFAULT_MAX_CONTENT_H, help="内容高度上限（默认 888）")
    args = parser.parse_args()

    source = Image.open(args.input).convert("RGBA")
    portrait = fit_to_canvas(source, args.margin_x, args.max_content_h)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    portrait.save(args.output, optimize=True)

    metrics = inspect_portrait(portrait)
    metrics["file"] = str(args.output)
    metrics["bytes"] = args.output.stat().st_size
    metrics["source"] = str(args.input)
    print(json.dumps(metrics, ensure_ascii=False))


if __name__ == "__main__":
    main()
