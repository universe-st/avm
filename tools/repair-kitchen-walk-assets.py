#!/usr/bin/env python3
"""御膳房行走 sheet 的抠像修整 + 自检（2026-12-06 邮件 245 / 2026-12-07 邮件 246）。

## 这个脚本守的三条铁律（详见 docs/ASSET-PIPELINE.md「行走 sheet」）

1. **整张 sheet 一个缩放**：所有帧用同一个比例、按**并集 bbox** 缩放，脚底对齐 `FIGURE_BOTTOM`。
   逐帧按各自 bbox 缩放会让人忽胖忽瘦（邮件 245 之前的 normalize-walk-sheet.py 就是逐帧等高）。
2. **抠像后必须做 edge despill**：半透明边缘像素的颜色改成最近实心像素的颜色，
   否则白底/绿幕会在角色轮廓上留一圈白边/绿边（邮件 246 用户原话「边上没抠干净」）。
   用 `--check` 量「白边占比」，超阈值直接失败。
3. **webp 用 quality=92 重存**：无损会把体积撑 3 倍（sheet 是 20×192×400 的大图）。

## 历史坑（别退回去）

- 2026-12-06（邮件 245）的补脸实现原来是「从边框泛洪、只穿过 alpha==0」→ 背景里 alpha≈1..10
  的抠像噪声会把泛洪挡住，整片半透明背景被误判成「脸」，补成 alpha=255 的白块 ——
  于是老麦身上长出白色大板。现在泛洪穿的是「alpha < 200 的全部像素」（即一切非实心像素），
  被实心像素包住的透明区才是洞；补洞也会先剔掉细碎噪声、并按头部区域裁剪。
- 老麦行走帧的**白脸谱**原本在抠图时整块变成透明（RGB 还在）。补洞后要把灰白底补成脸谱白
  `(250,248,250)`，但**有彩度的五官（红鼻/眼/嘴）必须保留原色**。

## 用法

    python3 tools/repair-kitchen-walk-assets.py --check            # 只报告，超标 exit 1
    python3 tools/repair-kitchen-walk-assets.py --check --json     # 给 vitest 用
    python3 tools/repair-kitchen-walk-assets.py --check --all      # 连带报告其它角色（只 warn）
    python3 tools/repair-kitchen-walk-assets.py --self-test        # 用合成的坏素材证明检查会失败
    python3 tools/repair-kitchen-walk-assets.py --apply            # 修 old_mai（已合格的方向不重存）
    python3 tools/repair-kitchen-walk-assets.py --apply --source-git 2a89c0a
        # ↑ public/ 下已经是「被 245 修法写坏的白块」时，从邮件 245 之前的干净 alpha 重新加工。
        #   2a89c0a = 邮件 245 之前那一版（walk sheet 还没有白块）。

`--apply` 只处理 `old_mai`，而且**已经通过自检的方向不会再存盘**（WebP 有损，反复存会掉画质）；
要强制重生就显式给 `--source-git` / `--source-dir`。`--widen-eunuch` 是邮件 245 的一次性横向加宽
（幂等，重复跑 ≈ ×1.000）。
"""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
import tempfile
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

sys.path.insert(0, str(Path(__file__).resolve().parent))
from walk_sheet_common import (  # noqa: E402
    PROPORTION_THRESHOLDS,
    ratio_violations,
    sheet_ratio_metrics,
)

ROOT = Path(__file__).resolve().parents[1]
CAST_DIR = ROOT / "public/assets/img/character/ch01/kitchen"
DIRS = ("down", "up", "left", "right", "down_left", "down_right", "up_left", "up_right")
#: 默认帧宽 / 帧高 / 帧数。`FRAME_W` 是**当前处理中的角色**的帧宽（`use_sheet_geometry()` 会改它），
#: 默认值单独存一份，别拿 `FRAME_W` 当默认值（会自己乘自己）。
DEFAULT_FRAME_W = 192
DEFAULT_MARGIN = 4
FRAME_W = DEFAULT_FRAME_W
FRAME_H = 400
FRAMES = 20
FIGURE_BOTTOM = 394
#: 单帧左右留白（避免 NEAREST 采样时蹭到隔壁帧）
MARGIN = DEFAULT_MARGIN

#: **按角色声明帧宽**（2026-12-08 邮件 251）。
#:
#: 老麦最宽的那一向（并集 bbox 184 宽 × 354 高）等比放大到静态图的 371 高需要 193px，
#: 192 的帧宽装不下 → 只能停在 354（比站姿矮 4.6%）。改成 200 之后
#: 8 个方向全部落到 371（20×200 = 4000 < 4096 的手机纹理上限）。
#: 其它角色仍是 192，所以**不能改全局 `CH01_KITCHEN_FRAME`**（运行时按角色取帧宽）。
#:
#: 2026-12-08 邮件 252 的朝向校准把「最宽的那一张」从 `up_right` 换到了 `up`
#: （同一份内容换了槽位），帧宽仍是 200：**最宽方向不能写死名字**，见 `widest_direction()`。
SHEET_FRAME_W = {"old_mai": 200}
#: 老麦最宽方向放到 371 高只剩 1px 边；内容居中贴图，1px 足够（`minMargin >= 1` 仍是硬约束）。
SHEET_MARGIN = {"old_mai": 1}


def frame_width_for(slug: str) -> int:
    return SHEET_FRAME_W.get(slug, DEFAULT_FRAME_W)


def use_sheet_geometry(slug: str) -> None:
    """切到某个角色的 sheet 几何（帧宽 / 留白）。所有读 sheet 的入口都要先调它。"""
    global FRAME_W, MARGIN
    FRAME_W = frame_width_for(slug)
    MARGIN = SHEET_MARGIN.get(slug, DEFAULT_MARGIN)


#: 从源图重加工时的干净基线（邮件 245 之前那一版）。
BASELINE_REV = "2a89c0a"

# ---- 自检阈值 ---------------------------------------------------------------
#: 轮廓上「近白」不透明像素占比上限。干净素材实测 1.0–3.1%，被 245 写坏的是 12–64%。
WHITE_RIM_MAX = 0.08
#: 轮廓上「高饱和绿」占比上限（绿幕没抠干净）。
GREEN_RIM_MAX = 0.03
#: 头部内部空洞上限（像素）。脸谱被整块抠掉时一帧约 2900。
FACE_HOLE_MAX = 400
#: 老麦脸谱白：头部区域白色不透明像素的中位数下限（一帧约 2000+）。
FACE_WHITE_MIN = 1200
#: 行走帧身高 vs 静态图身高的偏差上限（2026-12-08 邮件 251）。
#: 迈步时人物不该比站着矮/高一截 —— 192 帧宽装不下 371 高的东北向就是这么暴露的。
HEIGHT_DEV_MAX = 0.02
# 走/站比例、逐帧越界、脚底容差等阈值与判定统一在 `walk_sheet_common.py`
# （`PROPORTION_THRESHOLDS` / `sheet_ratio_metrics()` / `ratio_violations()`），
# 检查端 `repair-kitchen-walk-assets.py` 与生成端 `rebuild-guard-walk.py` 共用同一份，别在这里再写第二套。


# ---------------------------------------------------------------- 基础工具


def sheet_frames(sheet: Image.Image, width: int | None = None) -> list[np.ndarray]:
    """把横条切成 20 帧。

    `width` 默认 = 当前角色的帧宽；**读旧 sheet（几何还没换）时必须显式传它自己的帧宽**
    （`sheet.width // FRAMES`），否则 200 宽的切片会把 192 的图切歪、内容被读成一整块。
    """
    step = width or FRAME_W
    return [np.array(sheet.crop((i * step, 0, (i + 1) * step, FRAME_H)).convert("RGBA")).astype(np.int16) for i in range(FRAMES)]


def frame_bbox(alpha: np.ndarray, threshold: int = 128) -> tuple[int, int, int, int] | None:
    ys, xs = np.where(alpha > threshold)
    if len(xs) == 0:
        return None
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1


# `body_width` / `torso_width` 已抽到 `walk_sheet_common.py`（生成端与检查端同一口径）。


def head_white_count(frame: np.ndarray) -> int:
    """头部（内容上 45%）里「白但不透明」的像素数 —— 脸谱还在不在。"""
    alpha = frame[..., 3]
    box = frame_bbox(alpha)
    if box is None:
        return 0
    _, y0, _, y1 = box
    head_end = y0 + int(0.45 * (y1 - y0))
    rgb = frame[..., :3]
    mx = rgb.max(axis=2)
    mn = rgb.min(axis=2)
    white = (alpha > 200) & (mn > 210) & ((mx - mn) < 26)
    white[head_end:] = False
    return int(white.sum())


def rim_stats(frame: np.ndarray) -> tuple[float, float, int]:
    """轮廓（不透明且 3px 内有透明的像素）里近白 / 高饱和绿 的占比。"""
    alpha = frame[..., 3]
    rgb = frame[..., :3]
    opaque = alpha > 200
    if not opaque.any():
        return 0.0, 0.0, 0
    clear = (alpha < 40).astype(np.uint8) * 255
    grow = np.array(Image.fromarray(clear, "L").filter(ImageFilter.MaxFilter(7))) > 0
    rim = opaque & grow
    total = int(rim.sum())
    if total == 0:
        return 0.0, 0.0, 0
    mx = rgb.max(axis=2)
    mn = rgb.min(axis=2)
    white = rim & (mn > 225) & ((mx - mn) < 18)
    green = rim & ((rgb[..., 1] - np.maximum(rgb[..., 0], rgb[..., 2])) > 30)
    return float(white.sum()) / total, float(green.sum()) / total, total


def flood_from_border(passable: np.ndarray) -> np.ndarray:
    """从外框泛洪，穿过 passable 的像素；返回 visited。"""
    height, width = passable.shape
    seen = np.zeros((height, width), dtype=bool)
    queue: deque[tuple[int, int]] = deque()
    for x in range(width):
        for y in (0, height - 1):
            if passable[y, x] and not seen[y, x]:
                seen[y, x] = True
                queue.append((x, y))
    for y in range(height):
        for x in (0, width - 1):
            if passable[y, x] and not seen[y, x]:
                seen[y, x] = True
                queue.append((x, y))
    while queue:
        x, y = queue.popleft()
        for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            if 0 <= nx < width and 0 <= ny < height and passable[ny, nx] and not seen[ny, nx]:
                seen[ny, nx] = True
                queue.append((nx, ny))
    return seen


def interior_holes(frame: np.ndarray, head_only: bool = False) -> np.ndarray:
    """实心像素（alpha>=200）包住的非实心像素＝内部洞（脸谱被抠掉就是这种洞）。

    腿间/下摆下面也有「被包住的透明」，那不是坏素材——所以脸谱检查只看头部带（`head_only`）。
    """
    alpha = frame[..., 3]
    solid = alpha >= 200
    reached = flood_from_border(~solid)
    holes = (~reached) & (~solid)
    if not head_only:
        return holes
    box = frame_bbox(alpha)
    if box is None:
        return holes
    _, y0, _, y1 = box
    head_end = y0 + int(0.45 * (y1 - y0))
    keep = np.zeros_like(holes)
    keep[:head_end] = True
    return holes & keep


def nearest_solid_color(frame: np.ndarray, solid: np.ndarray, max_dist: int = 6) -> tuple[np.ndarray, np.ndarray]:
    """多源 BFS：每个像素取最近实心像素的颜色。用来做 despill。"""
    height, width = solid.shape
    color = np.zeros((height, width, 3), dtype=np.int16)
    dist = np.full((height, width), 255, dtype=np.int16)
    queue: deque[tuple[int, int]] = deque()
    for y, x in zip(*np.nonzero(solid)):
        dist[y, x] = 0
        color[y, x] = frame[y, x, :3]
        queue.append((int(x), int(y)))
    while queue:
        x, y = queue.popleft()
        distance = dist[y, x]
        if distance >= max_dist:
            continue
        current = color[y, x]
        for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            if 0 <= nx < width and 0 <= ny < height and dist[ny, nx] > distance + 1:
                dist[ny, nx] = distance + 1
                color[ny, nx] = current
                queue.append((nx, ny))
    return color, dist


# ---------------------------------------------------------------- 修整流水线


def repair_frame(frame: np.ndarray) -> tuple[np.ndarray, dict]:
    """单帧：清抠像噪声 → 补脸谱 → despill。"""
    out = frame.copy()
    alpha = out[..., 3]
    noise = int(((alpha > 0) & (alpha <= 10)).sum())  # 只数「几乎全透明但还没到 0」的抠像残渣
    out[alpha <= 10, 3] = 0
    alpha = out[..., 3]

    # 1) 脸谱洞：实心像素包住的透明区。只认「够大且在头部」的洞，避免把领口缝隙补成白条。
    holes = interior_holes(out)
    box = frame_bbox(alpha)
    filled = 0
    if box is not None and holes.any():
        x0, y0, x1, y1 = box
        head_end = y0 + int(0.45 * (y1 - y0))
        keep = np.zeros_like(holes)
        keep[y0:head_end] = True
        # 细长（领口缝/手臂缝）不要：按 3x3 腐蚀一刀，面积太小的自然没了。
        mask = Image.fromarray((holes & keep).astype(np.uint8) * 255, "L")
        eroded = np.array(mask.filter(ImageFilter.MinFilter(3))) > 0
        if eroded.sum() >= 60:
            holes = holes & keep
            filled = int(holes.sum())
            rgb = out[..., :3]
            chroma = rgb.max(axis=2) - rgb.min(axis=2)
            out[holes, 3] = 255
            # 灰白底 → 脸谱白；有彩度的像素（五官/噪声）交给下面的 despill 取邻近颜色。
            out[holes & (chroma < 30)] = (250, 248, 250, 255)

    alpha = out[..., 3]
    solid = alpha >= 200

    # 2) despill：半透明边缘的颜色取最近实心像素的颜色，去掉白/绿晕。
    color, dist = nearest_solid_color(out, solid)
    edge = (alpha > 0) & (alpha < 200)
    out[edge, :3] = color[edge]
    # 3) 离实心像素太远（>max_dist）的零散半透明残渣整片清掉（背景抠像噪声）。
    out[edge & (dist > 6), 3] = 0
    return out, {"noise": noise, "faceHole": filled}


def fit_sheet(
    frames: list[np.ndarray],
    target_height: int,
    frame_w: int | None = None,
    margin: int | None = None,
) -> tuple[list[np.ndarray], float]:
    """**整张 sheet 一个缩放**：并集 bbox 等比缩放，脚底对齐。

    `frame_w` / `margin` 默认取当前角色的几何（`use_sheet_geometry()`）；
    显式传值只给自检用（把同一批帧按「旧几何」重排，证明身高护栏会红）。
    """
    box_w = frame_w or FRAME_W
    box_margin = MARGIN if margin is None else margin
    boxes = [frame_bbox(frame[..., 3], 8) for frame in frames]
    boxes = [box for box in boxes if box is not None]
    if not boxes:
        return frames, 1.0
    ux0 = min(box[0] for box in boxes)
    uy0 = min(box[1] for box in boxes)
    ux1 = max(box[2] for box in boxes)
    uy1 = max(box[3] for box in boxes)
    union_w, union_h = ux1 - ux0, uy1 - uy0
    usable_w = box_w - box_margin * 2
    scale = min(target_height / union_h, usable_w / union_w)
    new_w = max(1, round(union_w * scale))
    new_h = max(1, round(union_h * scale))
    out: list[np.ndarray] = []
    for frame in frames:
        img = Image.fromarray(frame.astype(np.uint8), "RGBA").crop((ux0, uy0, ux1, uy1))
        img = img.resize((new_w, new_h), Image.LANCZOS)
        canvas = Image.new("RGBA", (box_w, FRAME_H), (0, 0, 0, 0))
        canvas.alpha_composite(img, ((box_w - new_w) // 2, FIGURE_BOTTOM - new_h))
        out.append(np.array(canvas).astype(np.int16))
    return out, scale


def still_height(slug: str, direction: str) -> int | None:
    """静态图里的实际身形高度（帧内像素）—— 行走帧身高要跟它对齐。"""
    still = CAST_DIR / slug / f"{slug}_{direction}.png"
    if not still.exists():
        return None
    box = frame_bbox(np.array(Image.open(still).convert("RGBA"))[..., 3])
    return (box[3] - box[1]) if box else None


def target_height_for(slug: str, direction: str) -> int:
    """目标高度 = 静态图的内容高（行走帧不该比站着矮一截）。"""
    still = CAST_DIR / slug / f"{slug}_{direction}.png"
    if not still.exists():
        return 371
    box = frame_bbox(np.array(Image.open(still).convert("RGBA"))[..., 3])
    return (box[3] - box[1]) if box else 371


def rebuild(slug: str, source_dir: Path | None, source_git: str | None, force: bool = False) -> list[str]:
    use_sheet_geometry(slug)
    log: list[str] = []
    tmp: tempfile.TemporaryDirectory | None = None
    if source_dir is None and source_git:
        tmp = tempfile.TemporaryDirectory()
        source_dir = Path(tmp.name)
        for direction in DIRS:
            rel = f"public/assets/img/character/ch01/kitchen/{slug}/{slug}_walk_{direction}.webp"
            data = subprocess.run(["git", "-C", str(ROOT), "show", f"{source_git}:{rel}"], capture_output=True, check=True).stdout
            (source_dir / f"{slug}_walk_{direction}.webp").write_bytes(data)
        log.append(f"[src] 基线取自 git {source_git}")
    try:
        for direction in DIRS:
            walk_path = CAST_DIR / slug / f"{slug}_walk_{direction}.webp"
            src_path = (source_dir / f"{slug}_walk_{direction}.webp") if source_dir else walk_path
            if not src_path.exists() or not walk_path.exists():
                log.append(f"[skip] {slug}_{direction}: 缺文件")
                continue
            source_sheet = Image.open(src_path)
            # 源 sheet 的帧宽可能还是旧的（192 → 200 的这一轮就是），按它自己的宽度切。
            frames = sheet_frames(source_sheet, source_sheet.width // FRAMES)
            fixed = []
            stats = {"noise": 0, "faceHole": 0}
            for frame in frames:
                out, info = repair_frame(frame)
                stats["noise"] += info["noise"]
                stats["faceHole"] += info["faceHole"]
                fixed.append(out)
            fixed, scale = fit_sheet(fixed, target_height_for(slug, direction))
            sheet = Image.new("RGBA", (FRAME_W * FRAMES, FRAME_H), (0, 0, 0, 0))
            for index, frame in enumerate(fixed):
                sheet.paste(Image.fromarray(frame.astype(np.uint8), "RGBA"), (index * FRAME_W, 0))
            heights = [frame_bbox(frame[..., 3]) for frame in fixed]
            median_h = int(np.median([b[3] - b[1] for b in heights if b])) if heights else 0
            note = (
                f"补脸 {stats['faceHole']}px 清噪 {stats['noise']}px"
                f" 统一缩放 ×{scale:.3f} → 高 {median_h}"
            )
            # 已经合格的 sheet 不再重存：WebP 有损，反复 apply 会一代代掉画质。
            # （要强制重生就显式给 `--source-git <rev>` / `--source-dir <dir>`。）
            #
            # 例外：**几何不对**（sheet 宽 ≠ 帧宽×帧数）必须重存 —— 2026-12-08 邮件 251
            # 把老麦从 192 改到 200 时，旧 sheet 的内容其实都合格，只是画布宽度是旧的。
            wrong_geometry = source_sheet.width != FRAME_W * FRAMES
            if (
                not force
                and not wrong_geometry
                and not metric_violations(slug, direction, sheet_metrics(slug, direction, sheet_frames(sheet), True))
            ):
                log.append(f"[--] {slug}_{direction}: {note}（已通过自检，不重存）")
                continue
            sheet.save(walk_path, format="WEBP", quality=92, method=6)
            log.append(f"[ok] {slug}_{direction}: {note}")
    finally:
        if tmp is not None:
            tmp.cleanup()
    return log


def widen_eunuch() -> list[str]:
    """邮件 245 的一次性修法：太监行走帧比静态图瘦一圈，按头宽统一横向展开。"""
    use_sheet_geometry("eunuch")
    log: list[str] = []

    def head_width(image: Image.Image) -> int | None:
        alpha = image.getchannel("A")
        width, height = image.size
        best = 0
        for y in range(0, int(height * 0.3)):
            xs = [x for x in range(width) if alpha.getpixel((x, y)) > 40]
            if xs:
                best = max(best, max(xs) - min(xs) + 1)
        return best or None

    for direction in DIRS:
        still_path = CAST_DIR / "eunuch" / f"eunuch_{direction}.png"
        walk_path = CAST_DIR / "eunuch" / f"eunuch_walk_{direction}.webp"
        if not walk_path.exists() or not still_path.exists():
            log.append(f"[skip] eunuch_{direction}: 缺文件")
            continue
        still_head = head_width(Image.open(still_path).convert("RGBA"))
        sheet = Image.open(walk_path).convert("RGBA")
        heads = []
        for index in range(FRAMES):
            frame = sheet.crop((index * FRAME_W, 0, (index + 1) * FRAME_W, FRAME_H))
            if frame.getchannel("A").getbbox() is None:
                continue
            head = head_width(frame)
            if head:
                heads.append(head)
        if not still_head or not heads:
            log.append(f"[skip] eunuch_{direction}: 量不到头宽")
            continue
        heads.sort()
        factor = still_head / heads[len(heads) // 2]
        factor = max(1.0, min(1.45, factor))
        if factor < 1.02:
            log.append(f"[--] eunuch_{direction}: 已经是宽的（×{factor:.3f}）")
            continue
        out = Image.new("RGBA", sheet.size, (0, 0, 0, 0))
        for index in range(FRAMES):
            frame = sheet.crop((index * FRAME_W, 0, (index + 1) * FRAME_W, FRAME_H))
            if frame.getchannel("A").getbbox() is None:
                out.paste(frame, (index * FRAME_W, 0))
                continue
            new_width = round(frame.width * factor)
            scaled = frame.resize((new_width, frame.height), Image.LANCZOS)
            canvas = Image.new("RGBA", (FRAME_W, FRAME_H), (0, 0, 0, 0))
            canvas.alpha_composite(scaled, ((FRAME_W - new_width) // 2, 0))
            out.paste(canvas, (index * FRAME_W, 0))
        out.save(walk_path, format="WEBP", quality=92, method=6)
        log.append(f"[ok] eunuch_{direction}: 横向 ×{factor:.3f}")
    return log


# ---------------------------------------------------------------- 自检


def still_face_white(slug: str, direction: str) -> int | None:
    """静态图上「脸谱白」的像素数 —— 行走帧的下限由它推（背面本来就没脸，不设限）。"""
    still = CAST_DIR / slug / f"{slug}_{direction}.png"
    if not still.exists():
        return None
    frame = np.array(Image.open(still).convert("RGBA")).astype(np.int16)
    return head_white_count(frame)


def _still_alpha(slug: str, direction: str) -> np.ndarray | None:
    path = CAST_DIR / slug / f"{slug}_{direction}.png"
    if not path.exists():
        return None
    return np.asarray(Image.open(path).convert("RGBA"))[:, :, 3].astype(np.int16)


def sheet_metrics(slug: str, direction: str, frames: list[np.ndarray], deep: bool) -> dict:
    """一张 sheet 的全部度量（`--check` 与 `--apply` 共用）。

    比例 / 逐帧 / 脚底部分直接调用 `walk_sheet_common.sheet_ratio_metrics()`（与生成端同源）；
    这里只保留旧有白边/脸谱/身高/留白的 deep 量法。
    """
    white_rim = 0.0
    green_rim = 0.0
    holes = 0
    whites: list[int] = []
    for frame in frames:
        white, green, _ = rim_stats(frame)
        white_rim = max(white_rim, white)
        green_rim = max(green_rim, green)
        if deep:
            holes = max(holes, int(interior_holes(frame, head_only=True).sum()))
            whites.append(head_white_count(frame))
    still_alpha = _still_alpha(slug, direction)
    if still_alpha is None:
        raise FileNotFoundError(f"缺静态图：{slug}_{direction}.png")
    shared = sheet_ratio_metrics(still_alpha, [frame[..., 3] for frame in frames], FRAME_W, FRAME_H, FIGURE_BOTTOM)
    static_h = shared["stillHeight"]
    face_white = int(np.median(whites)) if whites else None
    still_white = still_face_white(slug, direction) if deep and slug == "old_mai" else None
    return {
        "whiteRim": round(white_rim, 4),
        "greenRim": round(green_rim, 4),
        "faceHole": holes,
        "faceWhite": face_white,
        "faceWhiteMin": int(still_white * 0.55) if still_white and still_white >= 800 else None,
        # 兼容旧字段名（JSON/旧测试读这些）
        "bodyWidth": int(round(shared["walkBodyWidth"])),
        "bodyWidthDev": shared["frameBodyWidthDevMax"],
        "torsoWidth": int(round(shared["walkTorsoWidth"])),
        "bodyHeight": shared["walkHeight"],
        "bodyHeightDev": shared["frameHeightDevMax"],
        "stillHeight": static_h,
        "heightDev": shared["heightDev"],
        "minMargin": shared["minMargin"],
        # 统一比例护栏字段（与 rebuild-guard-walk.py 同口径）
        **shared,
    }


def metric_violations(slug: str, direction: str, entry: dict, *, height_strict: bool = True) -> list[str]:
    """旧有自检（白边/脸谱/帧间波动/身高/留白）—— `old_mai` 严判，其余角色按旧历史只 warn。"""
    problems: list[str] = []
    if entry["whiteRim"] > WHITE_RIM_MAX:
        problems.append(f"{slug}_{direction}: 白边 {entry['whiteRim'] * 100:.1f}% > {WHITE_RIM_MAX * 100:.0f}%")
    if entry["greenRim"] > GREEN_RIM_MAX:
        problems.append(f"{slug}_{direction}: 绿边 {entry['greenRim'] * 100:.1f}% > {GREEN_RIM_MAX * 100:.0f}%")
    if entry["faceHole"] > FACE_HOLE_MAX:
        problems.append(f"{slug}_{direction}: 头部空洞 {entry['faceHole']}px > {FACE_HOLE_MAX}")
    if entry["faceWhiteMin"] is not None and entry["faceWhite"] is not None and entry["faceWhite"] < entry["faceWhiteMin"]:
        problems.append(f"{slug}_{direction}: 脸谱白只剩 {entry['faceWhite']}px < {entry['faceWhiteMin']}")
    if height_strict and entry.get("heightDev") is not None and entry["heightDev"] > HEIGHT_DEV_MAX:
        problems.append(
            f"{slug}_{direction}: 行走帧高 {entry['bodyHeight']} ≠ 静态 {entry['stillHeight']}"
            f"（偏差 {entry['heightDev'] * 100:.1f}% > {HEIGHT_DEV_MAX * 100:.0f}%，帧宽 {FRAME_W} 可能不够）"
        )
    if entry["minMargin"] is not None and entry["minMargin"] < 1:
        problems.append(f"{slug}_{direction}: 内容顶到帧边（留白 {entry['minMargin']}px）")
    return problems


def check_slug(slug: str, deep: bool, strict: bool = True) -> dict:
    use_sheet_geometry(slug)
    result = {"slug": slug, "directions": {}, "violations": [], "warnings": []}
    for direction in DIRS:
        path = CAST_DIR / slug / f"{slug}_walk_{direction}.webp"
        entry: dict = {"file": str(path.relative_to(ROOT)), "missing": not path.exists()}
        if entry["missing"]:
            result["directions"][direction] = entry
            result["violations"].append(f"{slug}_{direction}: 缺文件")
            continue
        sheet = Image.open(path)
        frames = sheet_frames(sheet)
        bucket = result["violations" if strict else "warnings"]
        if sheet.width != FRAME_W * FRAMES:
            bucket.append(f"{slug}_{direction}: sheet 宽 {sheet.width} ≠ {FRAME_W * FRAMES}")
        entry.update({"width": sheet.width})
        entry.update(sheet_metrics(slug, direction, frames, deep))
        legacy = metric_violations(slug, direction, entry, height_strict=(slug == "old_mai"))
        bucket.extend(legacy)
        # 新比例护栏（含逐帧波动/脚底）对所有角色任何时候都是 violation（不再只对 old_mai 严判）
        result["violations"].extend(ratio_violations(slug, direction, entry))
        if slug != "old_mai" and entry.get("heightDev") is not None and entry["heightDev"] > HEIGHT_DEV_MAX:
            result["warnings"].append(
                f"{slug}_{direction}: 行走帧高 {entry['bodyHeight']} ≠ 静态 {entry['stillHeight']}"
                f"（偏差 {entry['heightDev'] * 100:.1f}% > {HEIGHT_DEV_MAX * 100:.0f}%，由 walkHeightByDir 运行时等比补偿）"
            )
        result["directions"][direction] = entry
    return result


def union_width(frame: np.ndarray) -> int:
    box = frame_bbox(frame[..., 3])
    return 0 if box is None else box[2] - box[0] + 1


def widest_direction(slug: str) -> str:
    """哪一方向的并集 bbox 最宽 —— 帧宽够不够只看它（2026-12-08 邮件 252 起不再写死名字）。"""
    best = "down"
    best_width = -1
    for direction in DIRS:
        path = CAST_DIR / slug / f"{slug}_walk_{direction}.webp"
        if not path.exists():
            continue
        frames = sheet_frames(Image.open(path).convert("RGBA"))
        width = max(union_width(frame) for frame in frames)
        if width > best_width:
            best, best_width = direction, width
    return best


def self_test() -> dict:
    """用合成素材证明检查真的会失败：干净 sheet 通过，加一圈白边后必须报。"""
    use_sheet_geometry("old_mai")
    widest = widest_direction("old_mai")
    good = Image.open(CAST_DIR / "old_mai" / f"old_mai_walk_{widest}.webp").convert("RGBA")
    frames = sheet_frames(good)
    clean_white = max(rim_stats(frame)[0] for frame in frames)
    dirty = []
    for frame in frames:
        alpha = frame[..., 3]
        clear = (alpha < 40).astype(np.uint8) * 255
        grow = np.array(Image.fromarray(clear, "L").filter(ImageFilter.MaxFilter(5))) > 0
        rim = (alpha > 0) & (alpha < 200) & grow
        frame[rim] = (252, 250, 252, 255)
        dirty.append(frame)
    dirty_white = max(rim_stats(frame)[0] for frame in dirty)
    # 身高护栏：把同一批帧按**装不下**的几何重排 —— 可用宽度比并集少 20px，
    # 只能停在比 371 矮一截（邮件 251 之前 192 帧宽装 184 宽的并集就是这种状态，
    # 停在 354）。`heightDev` 必须报。
    #
    # 别写死 192：2026-12-09 邮件 254 之后老麦最宽方向的并集是 174，192 已经装得下，
    # 写死就会「自检仍然绿、但其实什么都没证明」。现在按现场并集反推一个不够的宽度。
    union_w = max(union_width(frame) for frame in frames)
    narrow_w = max(64, union_w - 20)
    old_frames, old_scale = fit_sheet(frames, target_height_for("old_mai", widest), frame_w=narrow_w, margin=MARGIN)
    old_metrics = sheet_metrics("old_mai", widest, old_frames, True)

    # ---- 2026-12-19 走/站比例护栏负例（金吾卫右走变瘦） ----------------------------
    # 用一张干净 sheet 做两件事：
    # ① 每帧绕中心横向压 0.80 / 拉 1.30 → 中位数 widthRatio 必须越界；
    # ② 只把第 1 帧横向压 0.80（其余 19 帧原样）→ 中位数仍合格，必须由逐帧检查抓到。
    def squash_frames(source: list[np.ndarray], factor: float, only: int | None = None) -> list[np.ndarray]:
        out_frames: list[np.ndarray] = []
        for index, frame in enumerate(source):
            if only is not None and index != only:
                out_frames.append(frame)
                continue
            img = Image.fromarray(frame.astype(np.uint8), "RGBA")
            nw = max(1, round(FRAME_W * factor))
            resized = img.resize((nw, FRAME_H), Image.LANCZOS)
            cell = Image.new("RGBA", (FRAME_W, FRAME_H), (0, 0, 0, 0))
            if nw >= FRAME_W:
                left = (nw - FRAME_W) // 2
                cell.alpha_composite(resized.crop((left, 0, left + FRAME_W, FRAME_H)), (0, 0))
            else:
                cell.alpha_composite(resized, ((FRAME_W - nw) // 2, 0))
            out_frames.append(np.array(cell).astype(np.int16))
        return out_frames

    clean_width = sheet_metrics("old_mai", widest, frames, False)
    thin_metrics = sheet_metrics("old_mai", widest, squash_frames(frames, 0.80), False)
    fat_metrics = sheet_metrics("old_mai", widest, squash_frames(frames, 1.30), False)
    one_frame = sheet_metrics("old_mai", widest, squash_frames(frames, 0.80, only=1), False)
    thin_problems = ratio_violations("old_mai", widest, thin_metrics)
    fat_problems = ratio_violations("old_mai", widest, fat_metrics)
    one_problems = ratio_violations("old_mai", widest, one_frame)
    detected_width_thin = any("走/站头肩带比" in item for item in thin_problems) and not any(
        "走/站头肩带比" in item for item in ratio_violations("old_mai", widest, clean_width)
    )
    detected_width_fat = any("走/站头肩带比" in item for item in fat_problems)
    detected_frame_outlier = 1 in (one_frame.get("frameWidthOutOfBand") or []) and not any(
        "走/站头肩带比" in item for item in one_problems
    )
    detected_white = dirty_white > WHITE_RIM_MAX > clean_white
    detected_height = bool(old_metrics["heightDev"] is not None and old_metrics["heightDev"] > HEIGHT_DEV_MAX)
    return {
        "widestDirection": widest,
        "cleanWhiteRim": round(clean_white, 4),
        "dirtyWhiteRim": round(dirty_white, 4),
        "threshold": WHITE_RIM_MAX,
        "detected": bool(detected_white and detected_height and detected_width_thin and detected_width_fat and detected_frame_outlier),
        "detectedWhite": detected_white,
        "oldGeometryFrameWidth": narrow_w,
        "oldGeometryUnionWidth": union_w,
        "oldGeometryScale": round(old_scale, 4),
        "oldGeometryHeight": old_metrics["bodyHeight"],
        "oldGeometryHeightDev": old_metrics["heightDev"],
        "heightThreshold": HEIGHT_DEV_MAX,
        "detectedHeight": detected_height,
        "cleanWidthRatio": clean_width.get("widthRatio"),
        "thinWidthRatio": thin_metrics.get("widthRatio"),
        "fatWidthRatio": fat_metrics.get("widthRatio"),
        "oneFrameWidthRatio": one_frame.get("widthRatio"),
        "oneFrameOutOfBand": one_frame.get("frameWidthOutOfBand"),
        "widthThreshold": PROPORTION_THRESHOLDS["bodyWidthRatio"],
        "frameWidthThreshold": PROPORTION_THRESHOLDS["frameWidthRatio"],
        "detectedWidthThin": detected_width_thin,
        "detectedWidthFat": detected_width_fat,
        "detectedFrameOutlier": detected_frame_outlier,
    }


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true", help="只自检（超标 exit 1）")
    parser.add_argument("--apply", action="store_true", help="重生 old_mai 行走 sheet")
    parser.add_argument("--widen-eunuch", action="store_true", help="邮件 245 的太监横向加宽（幂等）")
    parser.add_argument("--source-git", default=None, help=f"从 git 取干净基线（邮件 245 之前 = {BASELINE_REV}）")
    parser.add_argument("--source-dir", default=None, help="从目录取干净基线（默认就地加工 public/）")
    parser.add_argument("--json", action="store_true", help="机器可读输出")
    parser.add_argument("--self-test", action="store_true", help="用合成坏素材验证检查会失败")
    parser.add_argument("--all", action="store_true", help="兼容旧命令（现在 --check 默认已覆盖全部五个角色）")
    args = parser.parse_args()

    if not CAST_DIR.exists():
        print(f"[fail] 找不到素材目录 {CAST_DIR}", file=sys.stderr)
        return 1

    if args.self_test:
        result = self_test()
        print(json.dumps(result, ensure_ascii=False) if args.json else result)
        return 0 if result["detected"] else 1

    if args.apply or args.widen_eunuch:
        log: list[str] = []
        if args.widen_eunuch:
            log += widen_eunuch()
        if args.apply:
            log += rebuild(
                "old_mai",
                Path(args.source_dir) if args.source_dir else None,
                args.source_git,
                force=bool(args.source_git or args.source_dir),
            )
        print("\n".join(log))
        if not args.check:
            return 0

    # 2026-12-19 起 `--check` 默认覆盖全部五个角色；新比例护栏对所有角色都是 violation
    # （`--all` 保留为兼容旧命令的别名，不再有「只 warn」的差别）。
    reports = [check_slug("old_mai", deep=True, strict=True)]
    reports += [check_slug(slug, deep=False, strict=False) for slug in ("eunuch", "old_ken", "cook", "guard")]
    violations = [item for report in reports for item in report["violations"]]
    warnings = [item for report in reports for item in report["warnings"]]
    if args.json:
        print(json.dumps({"reports": reports, "violations": violations, "warnings": warnings}, ensure_ascii=False))
    else:
        for report in reports:
            for direction, entry in report["directions"].items():
                if entry.get("missing"):
                    print(f"[缺] {report['slug']}_{direction}")
                    continue
                print(
                    f"[{report['slug']:7s}] {direction:11s} 白边 {entry['whiteRim'] * 100:5.1f}%"
                    f" 绿边 {entry['greenRim'] * 100:4.1f}% 空洞 {entry['faceHole']:5d}px"
                    f" 脸谱白 {str(entry['faceWhite']):>5s}(>={entry['faceWhiteMin']})"
                    f" 体宽 {entry['bodyWidth']:3d} 波动 {entry['bodyWidthDev'] * 100:4.1f}%"
                    f" 身高 {entry['bodyHeight']:3d} 波动 {entry['bodyHeightDev'] * 100:4.1f}%"
                    f" 走/站宽比 {entry.get('widthRatio')} 躯干比 {entry.get('torsoRatio')}"
                    f" 留白 {entry['minMargin']}px"
                )
        if warnings:
            print("\n[warn] 非本次护栏范围（同一类问题，未在这次改动）:")
            print("\n".join(f"  - {item}" for item in warnings))
        if violations:
            print("\n[fail] 自检不通过：")
            print("\n".join(f"  - {item}" for item in violations))
        else:
            print("\n[ok] 行走 sheet 自检通过")
    return 1 if violations else 0


if __name__ == "__main__":
    raise SystemExit(main())