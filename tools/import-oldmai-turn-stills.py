#!/usr/bin/env python3
"""把「游戏素材大师」sprite 项目里的**转圈截帧**静图搬进仓库（2026-12-09 邮件 255）。

## 为什么要这个工具

uid=255 用户原话：「你用转圈截帧法」——前斜向只有 ~20° 是「抽帧相位歪 + 后处理凑」攒出来的，
本轮回到唯一真值：**同一段转圈视频按实测角度重新截 8 张**，再按游戏里的画布规格落盘。

## 为什么不是「换槽位 / 镜像 / 宽度归一化」

那三样是 252/253/254 在没有正确角度素材时的补救。本工具**不改变任何角度**：
它只做「抠像 → 等比缩放到 371 高 → 底边 394 / 水平中心 112 → 落盘」。

唯一的人为对称是 `MIRROR_PAIRS`：每对方向只留**一张**来自视频的基准，另一张取它的
**逐像素镜像**。这不是凑角度（基准自己就是真 45°），而是仓库既有约定
（见 AGENTS.md 规则 46 第 ③ 条 / `docs/ASSET-PIPELINE.md`「方向校准」）：
`tools/fix-oldmai-proportions.py --check` 会逐像素比对三对，不镜像就红。

## 规格（与 `src/assets/keys.ts` 的 `oldMai` 对齐）

- 静态图 `224×400`，人物内容高 **371**，底边 **394**，水平中心 **112**；
- 三对镜像向逐像素相等（PNG 无损，所以是 `array_equal`）。

## 用法

    python3 tools/import-oldmai-turn-stills.py --check     # 只量项目里的图，打印角度/规格表
    python3 tools/import-oldmai-turn-stills.py --apply     # 抠像 + 缩放 + 镜像落盘
"""

from __future__ import annotations

import argparse
import json
import os
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
CAST_DIR = ROOT / "public/assets/img/character/ch01/kitchen"
SLUG = "old_mai"
PROJECT = Path(
    os.environ.get(
        "GMM_OLDMAI_PROJECT",
        Path.home() / ".dsh/game-material-master/projects/pmvx27yj9c39786",
    )
)

#: 插件里「方向 key」← → 仓库里的方向名。
DIRECTIONS = {
    "down": "front",
    "down_right": "downRight",
    "right": "right",
    "up_right": "upRight",
    "up": "back",
    "up_left": "upLeft",
    "left": "left",
    "down_left": "downLeft",
}
#: 每对里**取视频那一张**的方向；另一向是它的镜像。
MIRROR_PAIRS = (("down_left", "down_right"), ("up_left", "up_right"), ("left", "right"))

CANVAS = (224, 400)
FIGURE_HEIGHT = 371
FIGURE_BOTTOM = 394
CENTER_X = 112

#: 与 sprite 项目的 `settings` 同一组抠像参数（keyLow 14 / keyHigh 80 / despill 0.65），
#: 静图与行走 sheet 用同一套，边缘才不会一边软一边硬。
KEY_LOW = 14.0
KEY_HIGH = 80.0
DESPILL = 0.65

#: 期望宽高比（宽 / 高）。45° 斜向按 `W(45) ≈ W_front × cos45` 定带：
#: 这角色是「平涂贴片」，投影宽度随 cos 走，不按椭圆柱算
#: （实测 down 0.456 × cos45 = 0.322，本轮真 45° 量到 0.337）。
EXPECTED_RATIO = {
    "down": (0.44, 0.48),
    "up": (0.41, 0.45),
    "left": (0.29, 0.34),
    "right": (0.29, 0.34),
    "down_left": (0.31, 0.38),
    "down_right": (0.31, 0.38),
    "up_left": (0.33, 0.40),
    "up_right": (0.33, 0.40),
}


# ---------------------------------------------------------------- 抠像


def key_frame(rgb: np.ndarray) -> np.ndarray:
    """绿幕软 alpha + despill（greenness 口径，不受亮度影响）。"""
    rgb = rgb.astype(np.float32).copy()
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    greenness = g - np.maximum(r, b)
    alpha = np.clip((KEY_HIGH - greenness) / (KEY_HIGH - KEY_LOW) * 255.0, 0, 255)
    spill = np.clip(greenness, 0, None)
    rgb[..., 1] = np.clip(g - spill * DESPILL, 0, 255)
    return np.dstack([rgb, alpha]).astype(np.uint8)


def despill_edges(rgba: np.ndarray, max_dist: int = 6) -> np.ndarray:
    """半透明边缘的 RGB 换成最近实心像素的颜色（白边/绿边就是这么没的）。"""
    alpha = rgba[..., 3]
    solid = alpha >= 200
    if not solid.any():
        return rgba
    height, width = solid.shape
    color = np.zeros((height, width, 3), dtype=np.int16)
    dist = np.full((height, width), 255, dtype=np.int16)
    stack = [(int(x), int(y), 0) for y, x in zip(*np.nonzero(solid))]
    for x, y, d in stack:
        dist[y, x] = 0
        color[y, x] = rgba[y, x, :3]
    queue = [(x, y) for x, y, _ in stack]
    head = 0
    while head < len(queue):
        x, y = queue[head]
        head += 1
        distance = int(dist[y, x])
        if distance >= max_dist:
            continue
        current = color[y, x]
        for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            if 0 <= nx < width and 0 <= ny < height and dist[ny, nx] > distance + 1:
                dist[ny, nx] = distance + 1
                color[ny, nx] = current
                queue.append((nx, ny))
    out = rgba.copy()
    edge = (alpha > 0) & (alpha < 200)
    out[edge, :3] = color[edge]
    out[edge & (dist > max_dist), 3] = 0
    return out


def content_bbox(alpha: np.ndarray, threshold: int = 8) -> tuple[int, int, int, int] | None:
    ys, xs = np.where(alpha > threshold)
    if len(xs) == 0:
        return None
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1


def fit_static(rgba: np.ndarray) -> tuple[Image.Image, dict]:
    """等比缩放到 371 高、底边 394、水平中心 112（内容留白 ≥1px）。"""
    box = content_bbox(rgba[..., 3])
    if box is None:
        raise SystemExit("空图")
    x0, y0, x1, y1 = box
    crop = Image.fromarray(rgba[y0:y1, x0:x1], "RGBA")
    scale = FIGURE_HEIGHT / crop.height
    new_w = max(1, round(crop.width * scale))
    resized = crop.resize((new_w, FIGURE_HEIGHT), Image.LANCZOS)
    if new_w > CANVAS[0] - 2:
        raise SystemExit(f"内容宽 {new_w} 超过画布 {CANVAS[0]}（会顶到帧边）")
    canvas = Image.new("RGBA", CANVAS, (0, 0, 0, 0))
    canvas.alpha_composite(resized, (CENTER_X - new_w // 2, FIGURE_BOTTOM - FIGURE_HEIGHT))
    return canvas, {"width": new_w, "height": FIGURE_HEIGHT, "x": CENTER_X - new_w // 2}


# ---------------------------------------------------------------- 体检


def face_metrics(image: Image.Image) -> dict:
    """白脸谱面积 + 水平偏置（负 = 偏左），与 `calibrate-kitchen-dirs.py` 同口径。"""
    frame = np.asarray(image, dtype=np.int16)
    alpha = frame[..., 3]
    solid = alpha > 200
    box = content_bbox(alpha, 128)
    if box is None:
        return {"face": 0, "dx": 0.0}
    x0, y0, x1, y1 = box
    band = np.zeros(solid.shape, dtype=bool)
    band[y0 : y0 + int(0.45 * (y1 - y0)) + 1, x0 : x1 + 1] = True
    band &= solid
    r, g, b = (frame[..., i].astype(int) for i in range(3))
    mx = np.maximum(np.maximum(r, g), b)
    mn = np.minimum(np.minimum(r, g), b)
    face = band & (mn > 200) & ((mx - mn) < 30)
    ys, xs = np.nonzero(band)
    if len(xs) == 0 or not face.any():
        return {"face": 0, "dx": 0.0}
    head_cx = float(xs.mean())
    head_w = int(xs.max() - xs.min() + 1)
    _, fx = np.nonzero(face)
    return {
        "face": int(face.sum()),
        "dx": round((float(fx.mean()) - head_cx) / max(head_w, 1), 4),
    }


def rim_stats(image: Image.Image) -> dict:
    frame = np.asarray(image, dtype=np.int16)
    alpha = frame[..., 3]
    rgb = frame[..., :3]
    opaque = alpha > 200
    if not opaque.any():
        return {"white": 0.0, "green": 0.0}
    clear = (alpha < 40).astype(np.uint8) * 255
    grow = np.array(Image.fromarray(clear, "L").filter(ImageFilterMax(7))) > 0 if False else None
    # 3px 邻域里只要碰到透明，就算轮廓
    from PIL import ImageFilter

    grow = np.array(Image.fromarray(clear, "L").filter(ImageFilter.MaxFilter(7))) > 0
    rim = opaque & grow
    total = int(rim.sum())
    if total == 0:
        return {"white": 0.0, "green": 0.0}
    mx = rgb.max(axis=2)
    mn = rgb.min(axis=2)
    white = rim & (mn > 225) & ((mx - mn) < 18)
    green = rim & ((rgb[..., 1] - np.maximum(rgb[..., 0], rgb[..., 2])) > 30)
    return {"white": round(float(white.sum()) / total, 4), "green": round(float(green.sum()) / total, 4)}


def sash_width(image: Image.Image) -> int:
    """腰带（黑色横带）在最宽那一行的像素宽 —— 角度是否 ~45° 的独立证据。"""
    frame = np.asarray(image, dtype=np.int16)
    alpha = frame[..., 3]
    box = content_bbox(alpha, 128)
    if box is None:
        return 0
    _, y0, _, y1 = box
    solid = alpha > 128
    r, g, b = (frame[..., i].astype(int) for i in range(3))
    dark = solid & (r < 80) & (g < 80) & (b < 80)
    best = 0
    for y in range(y0 + int(0.50 * (y1 - y0)), y0 + int(0.62 * (y1 - y0)) + 1):
        seg = np.where(dark[y])[0]
        if len(seg) < 5:
            continue
        runs = np.split(seg, np.where(np.diff(seg) != 1)[0] + 1)
        run = max(runs, key=len)
        best = max(best, int(run[-1] - run[0] + 1))
    return best


def report(images: dict[str, Image.Image]) -> dict:
    table = {}
    for direction, image in images.items():
        box = content_bbox(np.asarray(image, dtype=np.int16)[..., 3], 128)
        width, height = (box[2] - box[0], box[3] - box[1])
        entry = {
            "width": width,
            "height": height,
            "ratio": round(width / height, 4),
            "band": EXPECTED_RATIO[direction],
            "sash": sash_width(image),
            **face_metrics(image),
            **rim_stats(image),
        }
        table[direction] = entry
    return table


def describe(table: dict) -> list[str]:
    lines = [
        f"{'dir':11s} {'w':>4s} {'h':>4s} {'ratio':>6s} {'band':>11s} {'sash':>5s}"
        f" {'face':>6s} {'face_dx':>8s} {'白边':>6s} {'绿边':>6s}"
    ]
    for direction, entry in table.items():
        lo, hi = entry["band"]
        lines.append(
            f"{direction:11s} {entry['width']:4d} {entry['height']:4d} {entry['ratio']:6.3f}"
            f" {lo:.2f}–{hi:.2f} {entry['sash']:5d} {entry['face']:6d} {entry['dx']:+8.3f}"
            f" {entry['white'] * 100:5.1f}% {entry['green'] * 100:5.1f}%"
        )
    return lines


def problems_of(table: dict, images: dict[str, Image.Image]) -> list[str]:
    problems: list[str] = []
    for direction, entry in table.items():
        lo, hi = entry["band"]
        if not lo <= entry["ratio"] <= hi:
            problems.append(f"{direction}: 宽高比 {entry['ratio']:.3f} 不在 {lo:.2f}–{hi:.2f}")
        if entry["height"] != FIGURE_HEIGHT:
            problems.append(f"{direction}: 身高 {entry['height']} ≠ {FIGURE_HEIGHT}")
        if entry["white"] > 0.08:
            problems.append(f"{direction}: 白边 {entry['white'] * 100:.1f}% > 8%")
        if entry["green"] > 0.03:
            problems.append(f"{direction}: 绿边 {entry['green'] * 100:.1f}% > 3%")
    # 前斜向不得比侧面窄（254 的病根）
    for diagonal, side in (("down_left", "left"), ("down_right", "right")):
        if table[diagonal]["ratio"] < table[side]["ratio"] + 0.02:
            problems.append(
                f"{diagonal}: 前斜向 {table[diagonal]['ratio']:.3f} 不比侧面"
                f" {table[side]['ratio']:.3f} 宽 0.02 以上"
            )
    # 前斜向不得「没转过去」：45° 的投影宽 ≈ 正面 × cos45，比正面窄两成以上才算真斜向。
    for diagonal in ("down_left", "down_right"):
        share = table[diagonal]["ratio"] / table["down"]["ratio"]
        if share > 0.84:
            problems.append(
                f"{diagonal}: 宽高比是正面的 {share:.2f} 倍（> 0.84 = 只转了约 30°，不是 45°）"
            )
    for a, b in MIRROR_PAIRS:
        if not np.array_equal(
            np.asarray(images[a]), np.asarray(images[b])[:, ::-1]
        ):
            problems.append(f"{a}:{b}: 静态图不是逐像素镜像")
    return problems


# ---------------------------------------------------------------- CLI


def load_project_images() -> dict[str, Image.Image]:
    images: dict[str, Image.Image] = {}
    for direction, key in DIRECTIONS.items():
        path = PROJECT / "images" / f"{key}.png"
        if not path.exists():
            raise SystemExit(f"缺图：{path}")
        images[direction] = Image.open(path).convert("RGB")
    return images


def build(images: dict[str, Image.Image]) -> dict[str, Image.Image]:
    out: dict[str, Image.Image] = {}
    for direction, image in images.items():
        keyed = despill_edges(key_frame(np.asarray(image)))
        still, _ = fit_static(keyed)
        out[direction] = still
    # 每对只留基准，另一向取逐像素镜像（仓库约定，不是凑角度）。
    for base, partner in MIRROR_PAIRS:
        out[partner] = out[base].transpose(Image.FLIP_LEFT_RIGHT)
    return out


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--apply", action="store_true", help="落盘（抠像 + 缩放 + 镜像）")
    parser.add_argument("--check", action="store_true", help="只打印体检表")
    parser.add_argument("--json", action="store_true")
    args = parser.parse_args()

    source = load_project_images()
    built = build(source)
    table = report(built)
    problems = problems_of(table, built)

    if args.apply:
        target_dir = CAST_DIR / SLUG
        target_dir.mkdir(parents=True, exist_ok=True)
        for direction, image in built.items():
            image.save(target_dir / f"{SLUG}_{direction}.png", "PNG")
        print(f"[ok] 已写入 {len(built)} 张静态图 → {target_dir}")

    if args.json:
        print(json.dumps({"table": table, "problems": problems}, ensure_ascii=False))
    else:
        print("\n".join(describe(table)))
        if problems:
            print("\n[fail] 体检不通过：")
            print("\n".join(f"  - {item}" for item in problems))
        else:
            print("\n[ok] 规格 + 角度体检通过")
    return 1 if problems else 0


if __name__ == "__main__":
    raise SystemExit(main())