#!/usr/bin/env python3
"""从 sprite 项目的行走视频重建御膳房老麦的 20 帧行走 sheet（2026-12-09 邮件 255）。

## 为什么是 20 帧、为什么要在视频里找步态周期

8 帧版本「鬼畜」的原因是按 4.5 秒等分抽 8 帧、相位每帧跳半个周期。这里沿用
`make-ch01-q-walk20.py` 的做法：在视频里找一个**首尾最像、且全窗口完整**的步态周期，
再在这个周期里均匀抽 20 帧，循环就闭合了。

## 三条铁律（`docs/ASSET-PIPELINE.md`「行走 sheet」/ AGENTS.md 规则 46）

1. **整张一个缩放**：20 帧取并集 bbox，等比缩放到静态图的 371 高，脚底对齐 `FIGURE_BOTTOM`。
   绝不逐帧按各自 bbox 缩放（那会把姿势差当尺寸差补掉，播起来忽胖忽瘦）。
2. **抠像后 despill**：半透明边缘的 RGB 换成最近实心像素的颜色（白边/绿边）。
3. **webp `quality=92`**，别用无损。

## 本工具额外守的两条（都是实测出来的）

- **水平锚点用头部中心，不用 bbox 中心**：手臂摆动会把 bbox 中心带偏
  （实测 `left` 的 bbox 中心在 358–389 之间摆 31px，头部中心只摆 1px），
  按 bbox 居中会让「走路时人左右横跳」。
- **脚底逐帧对齐 394**：视频里脚底线有 ±8px 起伏（模型画行走时脚不是钉在地上的），
  并集底边对齐会让一部分帧落在 386，护栏（394±1）过不了。

## 用法

    python3 tools/make-kitchen-walk20.py --apply            # 4 个基准方向 + 3 对镜像
    python3 tools/make-kitchen-walk20.py --check            # 只打印体检表（不写盘）
    python3 tools/make-kitchen-walk20.py --dirs down,left   # 只做指定方向

输出：`public/assets/img/character/ch01/kitchen/old_mai/old_mai_walk_<dir>.webp`（20×200×400）
"""

from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public/assets/img/character/ch01/kitchen/old_mai"
PROJECT = Path(
    os.environ.get(
        "GMM_OLDMAI_PROJECT",
        Path.home() / ".dsh/game-material-master/projects/pmvx27yj9c39786",
    )
)

#: 仓库方向名 → 插件视频 key
VIDEO_KEYS = {
    "down": "front",
    "down_right": "downRight",
    "right": "right",
    "up_right": "upRight",
    "up": "back",
    "up_left": "upLeft",
    "left": "left",
    "down_left": "downLeft",
}
#: 每对只做基准，另一向取基准的**逐帧镜像**（仓库约定，见 AGENTS.md 规则 46 ③）。
BASE_DIRS = ("down", "left", "up", "down_left")
MIRROR_OF = {"right": "left", "up_right": "up_left", "down_right": "down_left"}

FRAME_W, FRAME_H = 200, 400
FRAMES = 20
FIGURE_BOTTOM = 394
MARGIN = 1
WORK_SIZE = 768
ALPHA_CUTOFF = 60
EDGE_IGNORE = 4
#: 步态周期搜索范围（24fps：0.8–1.5 秒）。
LAG_RANGE = range(19, 37)
KEY_LOW, KEY_HIGH = 14.0, 80.0
DESPILL = 0.65


# ---------------------------------------------------------------- 抠像


def load_frames(video: Path, workdir: Path) -> list[Path]:
    target = workdir / "src"
    if target.exists():
        shutil.rmtree(target)
    target.mkdir(parents=True)
    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error", "-i", str(video), "-vf", f"scale={WORK_SIZE}:{WORK_SIZE}", str(target / "f%03d.png")],
        check=True,
    )
    return sorted(target.glob("f*.png"))


def key_frame(path: Path) -> np.ndarray:
    rgb = np.asarray(Image.open(path).convert("RGB"), dtype=np.float32)
    corners = np.concatenate(
        [
            rgb[:6, :6].reshape(-1, 3),
            rgb[:6, -6:].reshape(-1, 3),
            rgb[-6:, :6].reshape(-1, 3),
            rgb[-6:, -6:].reshape(-1, 3),
        ]
    )
    bg = np.median(corners, axis=0)
    is_green = bool(bg[1] - max(bg[0], bg[2]) > 40)
    working = rgb.copy()
    r, g, b = working[..., 0], working[..., 1], working[..., 2]
    if is_green:
        greenness = g - np.maximum(r, b)
        alpha = np.clip((KEY_HIGH - greenness) / (KEY_HIGH - KEY_LOW) * 255.0, 0, 255)
        working[..., 1] = np.clip(g - np.clip(greenness, 0, None) * DESPILL, 0, 255)
    else:
        dist = np.sqrt(((rgb - bg) ** 2).sum(axis=-1))
        tmp = Image.fromarray(rgb.astype(np.uint8)).copy()
        ImageDraw.floodfill(tmp, (1, 1), (255, 0, 255), thresh=26)
        filled = np.asarray(tmp).astype(int)
        bgmask = (filled[..., 0] > 250) & (filled[..., 1] < 6) & (filled[..., 2] > 250)
        alpha = np.where(bgmask, 0.0, 255.0)
        fringe = (~bgmask) & (dist < 34)
        alpha[fringe] = np.clip((dist[fringe] - 26.0) / 8.0 * 255.0, 0, 255)
    rgba = np.dstack([working, alpha]).astype(np.uint8)
    return despill_edges(rgba)


def despill_edges(rgba: np.ndarray, max_dist: int = 4) -> np.ndarray:
    alpha = rgba[..., 3]
    solid = alpha >= 200
    if not solid.any():
        return rgba
    height, width = solid.shape
    color = np.zeros((height, width, 3), dtype=np.int16)
    dist = np.full((height, width), 255, dtype=np.int16)
    queue: list[tuple[int, int]] = []
    for y, x in zip(*np.nonzero(solid)):
        dist[y, x] = 0
        color[y, x] = rgba[y, x, :3]
        queue.append((int(x), int(y)))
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


# ---------------------------------------------------------------- 版式


def content_bbox(alpha: np.ndarray) -> tuple[int, int, int, int] | None:
    work = alpha.copy()
    work[:EDGE_IGNORE] = 0
    work[-EDGE_IGNORE:] = 0
    work[:, :EDGE_IGNORE] = 0
    work[:, -EDGE_IGNORE:] = 0
    ys, xs = np.where(work > ALPHA_CUTOFF)
    if len(ys) < 100:
        return None
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1


def is_clipped(rgba: np.ndarray, margin: int = 2) -> bool:
    alpha = rgba[..., 3]
    return bool((alpha[:, :margin] > ALPHA_CUTOFF).any() or (alpha[:, -margin:] > ALPHA_CUTOFF).any())


def head_center_x(rgba: np.ndarray) -> float | None:
    box = content_bbox(rgba[..., 3])
    if box is None:
        return None
    x0, y0, x1, y1 = box
    band = int((y1 - y0) * 0.18)
    strip = rgba[y0 : y0 + band, :, 3] > ALPHA_CUTOFF
    xs = np.where(strip)[1]
    if len(xs) == 0:
        return None
    return float(xs.min() + xs.max()) / 2.0


def thumb(rgba: np.ndarray) -> np.ndarray | None:
    box = content_bbox(rgba[..., 3])
    if box is None:
        return None
    crop = Image.fromarray(rgba).crop(box).resize((64, 96), Image.LANCZOS)
    return np.asarray(crop.convert("L"), dtype=np.float32)


def find_cycle(thumbs: list[np.ndarray | None], usable: list[bool]) -> tuple[int, int, float]:
    best: tuple[float, int, int] | None = None
    for lag in LAG_RANGE:
        for start in range(0, len(thumbs) - lag):
            if not all(usable[start : start + lag + 1]):
                continue
            a, b = thumbs[start], thumbs[start + lag]
            if a is None or b is None:
                continue
            score = float(np.abs(a - b).mean())
            if best is None or score < best[0]:
                best = (score, start, lag)
    if best is None:
        print("  [warn] 找不到完整窗口，退回全区间")
        for lag in LAG_RANGE:
            for start in range(0, len(thumbs) - lag):
                a, b = thumbs[start], thumbs[start + lag]
                if a is None or b is None:
                    continue
                score = float(np.abs(a - b).mean())
                if best is None or score < best[0]:
                    best = (score, start, lag)
    if best is None:
        return 0, max(1, len(thumbs) // 3), float("nan")
    return best[1], best[2], best[0]


def static_geometry(direction: str) -> tuple[int, int]:
    """静态图的（内容宽, 内容高）—— 行走帧的高度与宽度都以它为基准。"""
    still = OUT / f"old_mai_{direction}.png"
    alpha = np.asarray(Image.open(still).convert("RGBA"))[..., 3]
    box = content_bbox(alpha)
    if box is None:
        return 169, 371
    return (box[2] - box[0]), (box[3] - box[1])


def warp_width(frame: np.ndarray, scale: float, head_frac: float = 0.30, ramp_frac: float = 0.06) -> np.ndarray:
    """肩线以上不动、以下按 `scale` 横向缩放（邮件 254 的「宽度归一化」那一套）。

    帧宽装不下时用它把**甩出去的手臂/下摆**横向收一点，而不是把人物整体缩小
    （缩小会让走路比站定矮一截）或者直接裁掉手指。
    """
    if abs(scale - 1.0) < 1e-3:
        return frame
    box = content_bbox(frame[..., 3])
    if box is None:
        return frame
    _, y0, _, y1 = box
    height = y1 - y0
    head_end = y0 + int(head_frac * height)
    ramp_end = head_end + max(1, int(ramp_frac * height))
    rows, width = frame.shape[:2]
    y = np.arange(rows, dtype=np.float32)
    t = np.clip((y - head_end) / max(1, ramp_end - head_end), 0.0, 1.0)
    row_scale = 1.0 + (scale - 1.0) * t
    cx = width / 2.0
    xs = np.arange(width, dtype=np.float32)[None, :]
    src_x = np.clip(cx + (xs - cx) / row_scale[:, None], 0, width - 1)
    x0 = np.floor(src_x).astype(np.int32)
    x1 = np.clip(x0 + 1, 0, width - 1)
    frac = (src_x - x0)[..., None]
    a01 = frame[..., 3].astype(np.float32) / 255.0
    premul = np.dstack([frame[..., :3].astype(np.float32) * a01[..., None], a01])
    rows_index = np.arange(rows, dtype=np.int32)[:, None]
    sampled = premul[rows_index, x0] * (1.0 - frac) + premul[rows_index, x1] * frac
    t3 = t[:, None, None]
    blended = premul * (1.0 - t3) + sampled * t3
    out = np.where((t > 0)[:, None, None], blended, premul)
    rgb = np.clip(out[..., :3] / np.maximum(out[..., 3:4], 1e-4), 0, 255)
    alpha = np.clip(out[..., 3:4], 0.0, 1.0) * 255.0
    return np.clip(np.rint(np.concatenate([rgb, alpha], axis=2)), 0, 255).astype(np.uint8)


def fit_sheet(frames: list[np.ndarray], height: int, static_width: int) -> tuple[Image.Image, dict]:
    """整张一个缩放（并集 bbox，按高度优先）+ **整向一个横向系数** + 逐帧脚底/头心对齐。

    为什么还要额外一个整向横向系数：模型画行走时人物比静图**整体宽 15–25%**
    （实测新一批 `down` 中位 228 / 静图 169），站着换走路会「忽然变胖」。
    这里用**同一方向所有帧一个系数**把它拉回静图宽度 —— 这是「整向一个系数」，
    不是逐帧缩放（逐帧缩放才是不许的那种：它把姿势差当尺寸差补掉）。
    头部也一起缩放：这是整向系数，跟 254 的「逐帧归一化不许碰头」不冲突。
    """
    boxes = [content_bbox(frame[..., 3]) for frame in frames]
    centres = [head_center_x(frame) for frame in frames]
    valid = [(box, centre) for box, centre in zip(boxes, centres) if box is not None]
    uy0 = min(box[1] for box, _ in valid)
    uy1 = max(box[3] for box, _ in valid)
    ux0 = min(box[0] + (FRAME_W / 2 - centre) for box, centre in valid if centre is not None)
    ux1 = max(box[2] + (FRAME_W / 2 - centre) for box, centre in valid if centre is not None)
    union_h = uy1 - uy0
    union_w = ux1 - ux0
    # 缩放基准用**帧高中位数**而不是并集最大高：并集最大高会把「迈步最高的那一帧」当 371，
    # 其余帧就整体偏矮（实测 up_left 中位只有 362，踩到护栏 364 的下限）。
    heights = [box[3] - box[1] for box, _ in valid]
    scale = height / float(np.median(heights))

    # 第一遍：按高度缩放 + 头心居中，量每帧宽度。
    temp: list[Image.Image] = []
    widths: list[int] = []
    canvas_w = int(round(union_w * scale)) + 8
    for index, frame in enumerate(frames):
        box = boxes[index]
        cell = Image.new("RGBA", (canvas_w, FRAME_H), (0, 0, 0, 0))
        if box is None:
            temp.append(cell)
            widths.append(0)
            continue
        crop = Image.fromarray(frame, "RGBA").crop(box)
        new_h = max(1, round(crop.height * scale))
        new_w = max(1, round(crop.width * scale))
        crop = crop.resize((new_w, new_h), Image.LANCZOS)
        hx = centres[index] or (box[0] + box[2]) / 2
        dx = int(round(canvas_w / 2 - (hx - box[0]) * scale))
        cell.alpha_composite(crop, (dx, FIGURE_BOTTOM - new_h))
        temp.append(cell)
        widths.append(new_w)

    median_w = int(np.median([w for w in widths if w > 0]))
    factor = min(1.0, static_width / median_w) if median_w else 1.0
    factor = max(0.68, factor)
    usable_w = FRAME_W - MARGIN * 2

    sheet = Image.new("RGBA", (FRAME_W * FRAMES, FRAME_H), (0, 0, 0, 0))
    squashed: list[float] = []
    for index, cell in enumerate(temp):
        if abs(factor - 1.0) > 1e-3:
            new_w = max(1, round(canvas_w * factor))
            scaled = cell.resize((new_w, FRAME_H), Image.LANCZOS)
            placed = Image.new("RGBA", (FRAME_W, FRAME_H), (0, 0, 0, 0))
            placed.alpha_composite(scaled, ((FRAME_W - new_w) // 2, 0))
            cell = placed
        alpha = np.asarray(cell)[..., 3]
        bbox = content_bbox(alpha)
        if bbox is None:
            sheet.paste(cell, (index * FRAME_W, 0))
            continue
        hx = head_center_x(np.asarray(cell))
        dx = 0 if hx is None else int(round(FRAME_W / 2 - hx))
        dy = FIGURE_BOTTOM - bbox[3]
        moved = Image.new("RGBA", (FRAME_W, FRAME_H), (0, 0, 0, 0))
        moved.alpha_composite(cell, (dx, dy))
        box2 = content_bbox(np.asarray(moved)[..., 3])
        if box2 is not None and (box2[2] - box2[0]) > usable_w:
            inner = max(0.85, usable_w / (box2[2] - box2[0]))
            warped = warp_width(np.asarray(moved), inner)
            fixed = Image.new("RGBA", (FRAME_W, FRAME_H), (0, 0, 0, 0))
            fixed.alpha_composite(Image.fromarray(warped, "RGBA"), (0, 0))
            moved = fixed
            squashed.append(round(inner, 3))
            box2 = content_bbox(np.asarray(moved)[..., 3])
        if box2 is not None and (box2[0] < MARGIN or box2[2] > FRAME_W - MARGIN):
            shift = MARGIN - box2[0] if box2[0] < MARGIN else (FRAME_W - MARGIN) - box2[2]
            shifted = Image.new("RGBA", (FRAME_W, FRAME_H), (0, 0, 0, 0))
            shifted.alpha_composite(moved, (shift, 0))
            moved = shifted
        sheet.paste(moved, (index * FRAME_W, 0))
    return sheet, {
        "scale": round(scale, 4),
        "union": (int(union_w), int(union_h)),
        "widthFactor": round(factor, 4),
        "medianWidth": median_w,
        "squashed": squashed,
    }


def build(direction: str, apply: bool) -> dict:
    video = PROJECT / "videos" / f"{VIDEO_KEYS[direction]}.mp4"
    if not video.exists():
        raise SystemExit(f"缺视频：{video}")
    static_w, height = static_geometry(direction)
    with tempfile.TemporaryDirectory() as tmp:
        workdir = Path(tmp)
        files = load_frames(video, workdir)
        keyed = [key_frame(path) for path in files]
    usable = [not is_clipped(frame) for frame in keyed]
    thumbs = [thumb(frame) for frame in keyed]
    start, lag, closure = find_cycle(thumbs, usable)
    picks = [start + round(i * lag / FRAMES) for i in range(FRAMES)]
    picks = [min(len(keyed) - 1, max(0, index)) for index in picks]
    frames = [keyed[index] for index in picks]
    sheet, info = fit_sheet(frames, height, static_w)

    widths, heads, heights, bottoms = [], [], [], []
    for index in range(FRAMES):
        cell = np.asarray(sheet.crop((index * FRAME_W, 0, (index + 1) * FRAME_W, FRAME_H)), dtype=np.int16)
        box = content_bbox(cell[..., 3])
        widths.append(box[2] - box[0])
        heights.append(box[3] - box[1])
        bottoms.append(box[3])
        heads.append(head_center_x(cell))
    result = {
        "direction": direction,
        "cycle": {"start": start, "length": lag, "closure": round(closure, 3)},
        "pickedFrames": picks,
        "frameWidthMedian": int(np.median(widths)),
        "frameWidthMin": min(widths),
        "frameWidthMax": max(widths),
        "frameHeightMedian": int(np.median(heights)),
        "footBottom": (min(bottoms), max(bottoms)),
        "headCentreSpread": round(float(np.nanmax(heads) - np.nanmin(heads)), 2),
        **info,
    }
    if apply:
        sheet.save(OUT / f"old_mai_walk_{direction}.webp", "WEBP", quality=92, method=6)
    return result


def mirror_sheet(direction: str, source: str, apply: bool) -> dict:
    path = OUT / f"old_mai_walk_{source}.webp"
    sheet = Image.open(path).convert("RGBA")
    out = Image.new("RGBA", sheet.size, (0, 0, 0, 0))
    for index in range(FRAMES):
        box = (index * FRAME_W, 0, (index + 1) * FRAME_W, FRAME_H)
        out.paste(sheet.crop(box).transpose(Image.FLIP_LEFT_RIGHT), (index * FRAME_W, 0))
    if apply:
        out.save(OUT / f"old_mai_walk_{direction}.webp", "WEBP", quality=92, method=6)
    return {"direction": direction, "mirrorOf": source}


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--apply", action="store_true")
    parser.add_argument("--dirs", default=",".join(BASE_DIRS))
    parser.add_argument("--json", action="store_true")
    parser.add_argument(
        "--mirror-only",
        action="store_true",
        help="只按现有基准 sheet 重写 3 张镜像（归一化之后必须补这一步，否则镜像对会被拉偏）",
    )
    args = parser.parse_args()
    dirs = [item.strip() for item in args.dirs.split(",") if item.strip()]

    if args.mirror_only:
        for direction, source in MIRROR_OF.items():
            mirror_sheet(direction, source, True)
        print(f"[ok] 已按基准重写 {len(MIRROR_OF)} 张逐帧镜像")
        return 0

    results = []
    for direction in dirs:
        info = build(direction, args.apply)
        results.append(info)
        if not args.json:
            print(
                f"[{'ok' if args.apply else '--'}] {direction:9s} 周期 f{info['cycle']['start']}+{info['cycle']['length']}"
                f"（闭合 {info['cycle']['closure']}）缩放 {info['scale']} 并集 {info['union']}"
                f" | 帧宽 {info['frameWidthMedian']} {info['frameWidthMin']}–{info['frameWidthMax']}"
                f" | 身高 {info['frameHeightMedian']} | 脚底 {info['footBottom'][0]}–{info['footBottom'][1]}"
                f" | 头心摆 {info['headCentreSpread']}px"
            )
    for direction, source in MIRROR_OF.items():
        if args.apply:
            mirror_sheet(direction, source, True)
    if args.apply:
        print(f"[ok] 已写入 {len(dirs)} 张基准 sheet + {len(MIRROR_OF)} 张逐帧镜像")
    if args.json:
        print(json.dumps(results, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())