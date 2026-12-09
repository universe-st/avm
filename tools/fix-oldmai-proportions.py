#!/usr/bin/env python3
"""老麦八方向「比例」修整 + 自检（2026-12-09 邮件 254）。

## 为什么要这个工具

用户原话（uid=254，两张实机截图）：「这两个场景里明显老麦还是瘦的变形了，图片素材拉伸有问题。」

先说清楚**不是**什么：

- 不是渲染拉伸。`src/actors/pair-actor.ts` 的 `castScale()` 是**等比**缩放（只按身高补偿），
  运行时没有任何非等比 scale。
- 不是 251/252/253 那一类「朝向错位」——那三个问题（帧宽不够、东北向走反、五角色错位）
  已经修完，`tools/calibrate-kitchen-dirs.py --check` 现在是自洽的。

是**素材本身的宽高比**对不上：

1. **前斜向用了侧面图**。252 的校准把 `down_left/down_right` 映射到了校准前的 `up_left`
   （一张「朝右的侧/背」）的镜像。静态 bbox 只剩 **109 宽 / 371 高 = 0.294** —— 比侧面
   （`left/right` 0.307）**还窄**。前斜向比纯侧面还窄，几何上讲不通：45° 正面应当落在
   正面(0.46)与侧面(0.31)之间，也就是 0.38–0.42。这就是截图里「背对/斜向时又细又长」的主因。
2. **后斜向偏窄**。`up_left/up_right` 是 123/371 = 0.332，只有正面背（`up` 0.426）的 78%。
   45° 背面不该比正背窄两成，目标 0.36–0.40。
3. **行走 sheet 的帧宽摆动**（同一方向 20 帧之间）：`up` 26%、`up_left/up_right` 26%、
   `down_left/down_right` 19%。摆臂会让人物在几帧里突然「缩一圈」。

## 三条修法（都不重新生成素材）

| 步骤 | 做什么 | 依据 |
| --- | --- | --- |
| `--swap-diagonals` | `down_left/down_right` 换回 git `6d26aa1` 的**正面 3/4**（静态 142 宽 / 行走 147） | 252 之前那两张才是「正面偏转」；同一张 + 逐帧镜像给另一向 |
| `--widen` | `up_left/up_right` 整向等比横向 ×1.146（123→141，0.380） | 45° 背面应 ≈ 正背的 0.9，且落在 0.36–0.40 |
| `--normalize` | 对 `up/up_left/up_right/down_left/down_right` 做**受限横向归一化** | 见下 |

### 横向归一化（本轮唯一的逐帧横向缩放，规矩写死在这里）

- **目标**：`T = 该方向静态图 bbox 宽`（即 sheet 帧宽中位数 = 静态 ×1.00，允许 0.95–1.0 带）；
- **限幅**：每帧系数 `s = clamp(T / 帧宽, 0.85, 1.20)`，被 clamp 的帧数与方向随报告吐出；
- **锚点**：脚底中心（`x = 帧宽/2`、`y = FIGURE_BOTTOM=394`）——**只改宽度，不改高度、不动脚底**；
- **头不动**：肩线以上（内容上 30%）横向**一个像素都不碰**，30%→36% 是斜坡过渡。
  这是本轮最关键的一条：整帧缩放会把头一起拉宽（实测 ±13%），播起来是「脑袋一胀一缩」；
  只压肩线以下，头部带摆动保持素材原值（1.6–5.2%），躯干的姿势差才被吃掉。
- **护栏**：帧宽（bbox）相对中位数的最大偏差 ≤10%、头部带（内容上 2%–16%）≤6%；
  内容留白 ≥1px；身高不变（371）。

## 用法

    python3 tools/fix-oldmai-proportions.py --check --json     # 体检（护栏 + 报告），超标 exit 1
    python3 tools/fix-oldmai-proportions.py --check            # 人读版（方向 × 宽度表）
    python3 tools/fix-oldmai-proportions.py --apply            # 三步全做（每步都幂等/可跳过）
    python3 tools/fix-oldmai-proportions.py --self-test --json # 反向证明：坏素材必须红

只动 `old_mai`：老肯/御厨/太监/禁军这一轮**不碰**（他们的斜向比例 0.38–0.45，没有这个问题）。
"""

from __future__ import annotations

import argparse
import io
import json
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
CAST_DIR = ROOT / "public/assets/img/character/ch01/kitchen"
SLUG = "old_mai"

DIRS = ("down", "up", "left", "right", "down_left", "down_right", "up_left", "up_right")
FRAME_W = 200          # 老麦的 sheet 帧宽（keys.ts 的 walkFrameWidth）
FRAME_H = 400
FRAMES = 20
FIGURE_BOTTOM = 394
STILL_CANVAS = (224, 400)

#: 期望宽高比（宽 / 高，身高都是 371）。
#:
#: **2026-12-09 邮件 255 改过前斜向的下限**：静图不再用「手挑的正面 3/4」，而是从转圈视频
#: 按实测角度重截（真的 45°）。旧下限 0.36 是按 254 换进来的那张**只转了 ~30°**的图定的
#: （0.456 × cos30° ≈ 0.395），拿它当 45° 会把「没转过去」当标准。
#: 这角色是平涂贴片，投影宽度随 cos 走：45° ≈ 正面 × 0.707 = 0.322，实测 0.340（含袍摆厚度）。
#: 所以下限放到 0.31；「不许没转过去」由下面 `DIAGONAL_SHARE_MAX` 那条单独守。
EXPECTED_RATIO: dict[str, tuple[float, float]] = {
    "down": (0.44, 0.48),
    "down_left": (0.31, 0.38),
    "down_right": (0.31, 0.38),
    "left": (0.29, 0.34),
    "right": (0.29, 0.34),
    "up": (0.41, 0.45),
    "up_left": (0.36, 0.40),
    "up_right": (0.36, 0.40),
}

#: 斜向**不许「没转过去」**：斜向宽高比 / 正面（或背面）宽高比 的上限。
#: 真 45° 落在 cos45 = 0.707 附近（实测前斜 0.345/0.456 = 0.76、后斜 0.364/0.445 = 0.82）；
#: 254 那张「30° 的正面 3/4」是 0.84、本轮修好之前 `down_left` 干脆等于正面（1.00）。
DIAGONAL_SHARE_MAX = {"down_left": 0.84, "down_right": 0.84, "up_left": 0.87, "up_right": 0.87}

#: 本轮做横向归一化的方向（`down` 本来就只有 2.3% 摆动、`left/right` 不在本轮范围）。
NORMALIZE_DIRS = ("up", "up_left", "up_right", "down_left", "down_right")
#: 帧宽系数限幅（超出就 clamp 并记录）。
CLAMP_LO, CLAMP_HI = 0.85, 1.20
#: 肩线以上不许动：内容高的 30% 是「头 + 帽」，30%→36% 斜坡。
HEAD_FRAC, RAMP_FRAC = 0.30, 0.06
#: 护栏：帧宽 / 头部带宽度相对中位数的最大偏差。
MAX_FRAME_WIDTH_DEV = 0.10
MAX_HEAD_BAND_DEV = 0.06
#: sheet 帧宽中位数 / 静态图宽度 的允许带（小于 1 = 走起来比站着略瘦，不至于发福）。
MEDIAN_TO_STILL = (0.95, 1.05)

#: 前斜向的「正面 3/4」源：252 校准之前的那一版（那时 down_right 还是正面偏转）。
DIAGONAL_SOURCE_REV = "6d26aa1"
#: 后斜向整向横向加宽的目标内容宽。
#: 2026-12-09 邮件 255 起**已经不需要手工加宽**：静图直接来自转圈视频的真 45° 截帧
#: （0.364），加宽只会把「真斜向」再拉胖。留空表 = 这一步只打印「跳过」。
WIDEN_TARGET: dict[str, int] = {}
#: 镜像对判定容差（WebP 有损：镜像后重编码，逐帧平均差实测 ≤0.9/255）。
MIRROR_MEAN_DIFF = 2.0


# ---------------------------------------------------------------- 基础工具


def still_path(direction: str) -> Path:
    return CAST_DIR / SLUG / f"{SLUG}_{direction}.png"


def walk_path(direction: str) -> Path:
    return CAST_DIR / SLUG / f"{SLUG}_walk_{direction}.webp"


def load_still(direction: str) -> Image.Image:
    return Image.open(still_path(direction)).convert("RGBA")


def load_sheet(direction: str, path: Path | None = None) -> Image.Image:
    return Image.open(path or walk_path(direction)).convert("RGBA")


def sheet_frames(sheet: Image.Image) -> list[np.ndarray]:
    return [
        np.asarray(sheet.crop((i * FRAME_W, 0, (i + 1) * FRAME_W, FRAME_H)), dtype=np.int16)
        for i in range(FRAMES)
    ]


def content_bbox(alpha: np.ndarray, threshold: int = 8) -> tuple[int, int, int, int] | None:
    ys, xs = np.where(alpha > threshold)
    if len(xs) == 0:
        return None
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1


def content_width(alpha: np.ndarray) -> int:
    box = content_bbox(alpha)
    return 0 if box is None else box[2] - box[0]


def row_width(alpha: np.ndarray, frac: float) -> int:
    """内容高度 `frac` 那一行有多宽（画在画面上的宽度，含甩出去的袖子）。"""
    box = content_bbox(alpha)
    if box is None:
        return 0
    _, y0, _, y1 = box
    y = min(y1 - 1, y0 + int(frac * (y1 - y0 - 1)))
    xs = np.where(alpha[y] > 128)[0]
    return int(xs.max() - xs.min() + 1) if len(xs) else 0


def head_band_width(alpha: np.ndarray) -> int:
    """头部带宽度 = 内容上 2%–12% **逐行密集采样**的中位数（帽子 + 脸，刚性锚）。

    只取 2%–12%：13%–16% 已经落在鬓角/帽翅的锯齿上（同一张 sheet 里 93 vs 114，
    摆动 21%），那是锯齿不是头。密集采样（步长 1%）比稀疏取点稳得多。
    """
    box = content_bbox(alpha)
    if box is None:
        return 0
    _, y0, _, y1 = box
    height = y1 - y0
    widths: list[int] = []
    for step in range(20, 121, 10):
        frac = step / 1000.0
        y = min(y1 - 1, y0 + int(frac * (height - 1)))
        xs = np.where(alpha[y] > 128)[0]
        if len(xs):
            widths.append(int(xs.max() - xs.min() + 1))
    widths.sort()
    return widths[len(widths) // 2] if widths else 0


def max_dev(values: list[int]) -> float:
    """相对中位数的最大偏差（与 `repair-kitchen-walk-assets.py` 的 bodyWidthDev 同口径）。"""
    if not values:
        return 0.0
    ordered = sorted(values)
    median = ordered[len(ordered) // 2]
    if median == 0:
        return 0.0
    return max(abs(value - median) / median for value in ordered)


# ---------------------------------------------------------------- 横向变形


def warp_width(frame: np.ndarray, scale: float) -> np.ndarray:
    """肩线以上不动、以下按 `scale` 横向缩放（锚点 = 帧中心 / 脚底）。

    全程在**预乘 alpha** 的浮点域里做（RGB 与 alpha 同单位）：直接插值非预乘 RGBA
    会让透明像素的黑渗进轮廓（出来一圈灰边），而预乘 alpha 混回非预乘时要除以
    **0–1 的 alpha**——除成 0–255 的话整张图会黑掉、alpha 掉到 1/255（第一版就踩了）。
    """
    if abs(scale - 1.0) < 1e-3:
        return frame
    box = content_bbox(frame[..., 3])
    if box is None:
        return frame
    _, y0, _, y1 = box
    height = y1 - y0
    head_end = y0 + int(HEAD_FRAC * height)
    ramp_end = head_end + max(1, int(RAMP_FRAC * height))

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
    merged = np.concatenate([rgb, alpha], axis=2)
    return np.clip(np.rint(merged), 0, 255).astype(np.int16)


def widen_uniform(image: np.ndarray, scale: float) -> np.ndarray:
    """整向等比横向放大（头也一起，但这是**整向一个系数**，不是逐帧）。

    以画布中心为锚：静态图 224 宽、sheet 单帧 200 宽，内容本来就居中，
    所以中心缩放不会让脚底/中线漂移。
    """
    if abs(scale - 1.0) < 1e-3:
        return image
    height, width = image.shape[:2]
    canvas = Image.fromarray(image.astype(np.uint8), "RGBA")
    new_w = max(1, int(round(width * scale)))
    scaled = canvas.resize((new_w, height), Image.LANCZOS)
    out = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    out.alpha_composite(scaled, ((width - new_w) // 2, 0))
    return np.asarray(out, dtype=np.int16)


def mirror_frames(sheet: Image.Image) -> Image.Image:
    """行走 sheet 必须**逐帧**镜像（整张镜像会把 20 帧的顺序翻过来）。"""
    out = Image.new("RGBA", sheet.size, (0, 0, 0, 0))
    for index in range(FRAMES):
        box = (index * FRAME_W, 0, (index + 1) * FRAME_W, sheet.height)
        out.paste(sheet.crop(box).transpose(Image.FLIP_LEFT_RIGHT), (index * FRAME_W, 0))
    return out


# ---------------------------------------------------------------- 三步修整


def face_dx(image: Image.Image) -> float:
    """白脸谱的水平偏置（负 = 偏左）。判「这张图是左前还是右前」只看它。"""
    frame = np.asarray(image, dtype=np.int16)
    alpha = frame[..., 3]
    solid = alpha > 200
    box = content_bbox(solid, 128)
    if box is None:
        return 0.0
    x0, y0, x1, y1 = box
    band = np.zeros(solid.shape, dtype=bool)
    band[y0:y0 + int(0.45 * (y1 - y0)) + 1, x0:x1 + 1] = True
    band &= solid
    r, g, b = (frame[..., i].astype(int) for i in range(3))
    mx = np.maximum(np.maximum(r, g), b)
    mn = np.minimum(np.minimum(r, g), b)
    face = band & (mn > 200) & ((mx - mn) < 30)
    ys, xs = np.nonzero(band)
    if len(xs) == 0 or not face.any():
        return 0.0
    head_cx = float(xs.mean())
    head_w = int(xs.max() - xs.min() + 1)
    _, fx = np.nonzero(face)
    return round((float(fx.mean()) - head_cx) / max(head_w, 1), 4)


def git_blob(rev: str, relative: str) -> bytes:
    proc = subprocess.run(
        ["git", "-C", str(ROOT), "show", f"{rev}:{relative}"], capture_output=True, check=False
    )
    if proc.returncode != 0:
        raise SystemExit(f"git show {rev}:{relative} 失败：{proc.stderr.decode('utf-8', 'ignore')[:200]}")
    return proc.stdout


def already_diagonal_fixed() -> bool:
    left, right = load_still("down_left"), load_still("down_right")
    lw = content_width(np.asarray(left, dtype=np.int16)[..., 3])
    rw = content_width(np.asarray(right, dtype=np.int16)[..., 3])
    lo, hi = EXPECTED_RATIO["down_left"]
    in_band = lo * 371 <= lw <= hi * 371 + 2 and lo * 371 <= rw <= hi * 371 + 2
    mirrored = np.array_equal(
        np.asarray(left, dtype=np.int16)[:, ::-1], np.asarray(right, dtype=np.int16)
    )
    return bool(in_band and mirrored)


def swap_diagonals(force: bool = False) -> list[str]:
    """`down_left/down_right` ← git `6d26aa1` 的正面 3/4（一张 + 逐帧镜像）。"""
    if not force and already_diagonal_fixed():
        return ["[--] 前斜向已是「正面 3/4 + 镜像」，跳过"]
    still_rel = f"public/assets/img/character/ch01/kitchen/{SLUG}/{SLUG}_down_right.png"
    walk_rel = f"public/assets/img/character/ch01/kitchen/{SLUG}/{SLUG}_walk_down_right.webp"
    source_still = Image.open(io.BytesIO(git_blob(DIAGONAL_SOURCE_REV, still_rel))).convert("RGBA")
    source_sheet = Image.open(io.BytesIO(git_blob(DIAGONAL_SOURCE_REV, walk_rel))).convert("RGBA")
    if source_still.size != STILL_CANVAS:
        raise SystemExit(f"{DIAGONAL_SOURCE_REV} 的静态图画布 {source_still.size} ≠ {STILL_CANVAS}")
    if source_sheet.size != (FRAME_W * FRAMES, FRAME_H):
        raise SystemExit(f"{DIAGONAL_SOURCE_REV} 的 sheet 尺寸 {source_sheet.size} 不对")

    dx = face_dx(source_still)
    # 偏左（dx<0）的那张给 `down_left`，镜像给 `down_right`；偏右就反过来。
    left_is_source = dx <= 0
    writes = [
        ("down_left", source_still if left_is_source else source_still.transpose(Image.FLIP_LEFT_RIGHT),
         source_sheet if left_is_source else mirror_frames(source_sheet)),
        ("down_right", source_still.transpose(Image.FLIP_LEFT_RIGHT) if left_is_source else source_still,
         mirror_frames(source_sheet) if left_is_source else source_sheet),
    ]
    log = [f"[src] {DIAGONAL_SOURCE_REV} 的 down_right（{content_width(np.asarray(source_still, dtype=np.int16)[..., 3])} 宽，"
           f"face_dx {dx:+.3f}）→ {'down_left' if left_is_source else 'down_right'}，另一向取逐帧镜像"]
    for direction, still, sheet in writes:
        still.save(still_path(direction), "PNG")
        sheet.save(walk_path(direction), "WEBP", quality=92, method=6)
        width = content_width(np.asarray(still, dtype=np.int16)[..., 3])
        log.append(f"[ok] {SLUG}_{direction}: 静态 {width}×371（{width / 371:.3f}）+ 行走 sheet 已逐帧镜像")
    return log


def widen_back_diagonals(force: bool = False) -> list[str]:
    """`up_left/up_right` 整向横向放大到 0.380 宽高比。

    **只横向放大一张，另一张取它的逐帧镜像**：两张各自 LANCZOS 放大时，
    奇偶宽度会让重采样网格错半个像素（实测镜像互差 5.9/255，比 WebP 噪声大 6 倍），
    之后 `calibrate-kitchen-dirs.py --check` 的「逐像素镜像 ≈1.0」就不成立了。
    """
    log: list[str] = []
    source = "up_right"          # 252 校准里它是原图，up_left 是它的镜像
    partner = "up_left"
    target = WIDEN_TARGET.get(partner)
    if target is None:
        return ["[--] 后斜向不再手工加宽（255 起静图就是转圈视频里的真 45°），跳过"]
    still = np.asarray(load_still(source), dtype=np.int16)
    current = content_width(still[..., 3])
    factor = target / current if current else 1.0
    if not force and abs(current - target) <= 1:
        log.append(f"[--] {SLUG}_{source}/{partner}: 已是 {current} 宽（目标 {target}），跳过")
        return log

    widened_still = widen_uniform(still, factor)
    Image.fromarray(widened_still.astype(np.uint8), "RGBA").save(still_path(source), "PNG")
    Image.fromarray(np.ascontiguousarray(widened_still[:, ::-1]).astype(np.uint8), "RGBA").save(
        still_path(partner), "PNG"
    )

    sheet = load_sheet(source)
    out = Image.new("RGBA", sheet.size, (0, 0, 0, 0))
    for index, frame in enumerate(sheet_frames(sheet)):
        widened = widen_uniform(frame, factor)
        out.paste(Image.fromarray(widened.astype(np.uint8), "RGBA"), (index * FRAME_W, 0))
    out.save(walk_path(source), "WEBP", quality=92, method=6)
    mirror_frames(out).save(walk_path(partner), "WEBP", quality=92, method=6)
    new_width = content_width(widened_still[..., 3])
    log.append(
        f"[ok] {SLUG}_{source}: 横向 ×{factor:.3f}，静态 {current}→{new_width} 宽"
        f"（{new_width / 371:.3f}）；sheet 20 帧同系数，{partner} = 它的逐帧镜像"
    )
    return log


def normalize_sheet(direction: str, dry_run: bool = False) -> dict:
    """按静态图宽度做受限横向归一化（肩线以下、脚底锚定、限幅 0.85–1.20）。"""
    still = np.asarray(load_still(direction), dtype=np.int16)
    target = content_width(still[..., 3])
    sheet = load_sheet(direction)
    frames = sheet_frames(sheet)
    before = [content_width(frame[..., 3]) for frame in frames]
    head_before = [head_band_width(frame[..., 3]) for frame in frames]
    scales: list[float] = []
    clamped = 0
    out = Image.new("RGBA", sheet.size, (0, 0, 0, 0))
    for index, frame in enumerate(frames):
        raw = target / before[index] if before[index] else 1.0
        scale = max(CLAMP_LO, min(CLAMP_HI, raw))
        if abs(scale - raw) > 1e-6:
            clamped += 1
        scales.append(scale)
        warped = warp_width(frame, scale)
        out.paste(Image.fromarray(warped.astype(np.uint8), "RGBA"), (index * FRAME_W, 0))
    after = [content_width(np.asarray(out.crop((i * FRAME_W, 0, (i + 1) * FRAME_W, FRAME_H)), dtype=np.int16)[..., 3])
             for i in range(FRAMES)]
    head_after = [
        head_band_width(np.asarray(out.crop((i * FRAME_W, 0, (i + 1) * FRAME_W, FRAME_H)), dtype=np.int16)[..., 3])
        for i in range(FRAMES)
    ]
    changed = any(abs(scale - 1.0) > 0.005 for scale in scales)
    if changed and not dry_run:
        out.save(walk_path(direction), "WEBP", quality=92, method=6)
    return {
        "direction": direction,
        "targetWidth": target,
        "written": bool(changed and not dry_run),
        "medianBefore": int(np.median(before)),
        "medianAfter": int(np.median(after)),
        "widthDevBefore": round(max_dev(before), 4),
        "widthDevAfter": round(max_dev(after), 4),
        "headDevBefore": round(max_dev(head_before), 4),
        "headDevAfter": round(max_dev(head_after), 4),
        "minScale": round(min(scales), 4),
        "maxScale": round(max(scales), 4),
        "clampedFrames": clamped,
        "footBottom": int(content_bbox(np.asarray(out.crop((0, 0, FRAME_W, FRAME_H)), dtype=np.int16)[..., 3])[3]),
    }


# ---------------------------------------------------------------- 体检


def measure(direction: str) -> dict:
    still = np.asarray(load_still(direction), dtype=np.int16)
    alpha = still[..., 3]
    box = content_bbox(alpha, 128)
    width, height = (box[2] - box[0], box[3] - box[1])
    frames = sheet_frames(load_sheet(direction))
    widths = [content_width(frame[..., 3]) for frame in frames]
    heads = [head_band_width(frame[..., 3]) for frame in frames]
    bottoms = [content_bbox(frame[..., 3])[3] for frame in frames]
    heights = [content_bbox(frame[..., 3])[3] - content_bbox(frame[..., 3])[1] for frame in frames]
    margins = []
    for frame in frames:
        frame_box = content_bbox(frame[..., 3])
        margins.append(min(frame_box[0], FRAME_W - frame_box[2]))
    median_width = int(np.median(widths))
    lo, hi = EXPECTED_RATIO[direction]
    return {
        "direction": direction,
        "stillWidth": width,
        "stillHeight": height,
        "stillRatio": round(width / height, 4),
        "ratioBand": [lo, hi],
        "stillFaceDx": face_dx(load_still(direction)),
        "frameWidthMedian": median_width,
        "frameWidthMin": min(widths),
        "frameWidthMax": max(widths),
        "frameWidthDev": round(max_dev(widths), 4),
        "headWidthDev": round(max_dev(heads), 4),
        "frameHeightMedian": int(np.median(heights)),
        "medianToStill": round(median_width / width, 4) if width else None,
        "footBottomMin": min(bottoms),
        "footBottomMax": max(bottoms),
        "minMargin": min(margins),
    }


def violations_of(entries: dict[str, dict], normalized_only: bool = True) -> list[str]:
    problems: list[str] = []
    left = entries["left"]
    right = entries["right"]
    for direction, entry in entries.items():
        lo, hi = entry["ratioBand"]
        ratio = entry["stillRatio"]
        if not lo <= ratio <= hi:
            problems.append(
                f"{SLUG}_{direction}: 静态宽高比 {ratio:.3f} 不在 {lo:.2f}–{hi:.2f}"
                f"（{entry['stillWidth']}×{entry['stillHeight']}）"
            )
        if entry["frameHeightMedian"] < 364:
            problems.append(f"{SLUG}_{direction}: 行走帧身高 {entry['frameHeightMedian']} < 364")
        if entry["minMargin"] < 1:
            problems.append(f"{SLUG}_{direction}: 内容顶到帧边（留白 {entry['minMargin']}px）")
        if entry["footBottomMin"] < FIGURE_BOTTOM - 1 or entry["footBottomMax"] > FIGURE_BOTTOM + 1:
            problems.append(
                f"{SLUG}_{direction}: 脚底 {entry['footBottomMin']}–{entry['footBottomMax']} 不在 {FIGURE_BOTTOM}±1"
            )
        if normalized_only and direction in NORMALIZE_DIRS:
            if entry["frameWidthDev"] > MAX_FRAME_WIDTH_DEV:
                problems.append(
                    f"{SLUG}_{direction}: 帧宽摆动 {entry['frameWidthDev'] * 100:.1f}% > "
                    f"{MAX_FRAME_WIDTH_DEV * 100:.0f}%（{entry['frameWidthMin']}–{entry['frameWidthMax']}）"
                )
            if entry["headWidthDev"] > MAX_HEAD_BAND_DEV:
                problems.append(
                    f"{SLUG}_{direction}: 头部带宽度摆动 {entry['headWidthDev'] * 100:.1f}% > "
                    f"{MAX_HEAD_BAND_DEV * 100:.0f}%"
                )
            low, high = MEDIAN_TO_STILL
            if entry["medianToStill"] is not None and not low <= entry["medianToStill"] <= high:
                problems.append(
                    f"{SLUG}_{direction}: 行走帧宽中位数 {entry['frameWidthMedian']} / 静态 {entry['stillWidth']}"
                    f" = {entry['medianToStill']:.3f} 不在 {low}–{high}"
                )
    # 斜向**不许没转过去**：宽高比要明显比正面/背面窄（真 45° ≈ 0.71–0.82 倍）。
    for diagonal, reference in (
        ("down_left", "down"),
        ("down_right", "down"),
        ("up_left", "up"),
        ("up_right", "up"),
    ):
        share = entries[diagonal]["stillRatio"] / entries[reference]["stillRatio"] if entries[reference]["stillRatio"] else 1.0
        limit = DIAGONAL_SHARE_MAX[diagonal]
        if share > limit:
            problems.append(
                f"{SLUG}_{diagonal}: 宽高比是 {reference} 的 {share:.2f} 倍（> {limit:.2f}"
                f" → 没转到 45°，只是正面/背面稍微偏了一点）"
            )
    # 前斜向**不得**比侧面还窄（这就是 254 的病根）。
    for diagonal in ("down_left", "down_right"):
        side = left if diagonal == "down_left" else right
        if entries[diagonal]["stillRatio"] < side["stillRatio"] + 0.02:
            problems.append(
                f"{SLUG}_{diagonal}: 前斜向 {entries[diagonal]['stillRatio']:.3f} 不比侧面 "
                f"{side['stillRatio']:.3f} 宽 0.02 以上（45° 正面不可能比纯侧面窄）"
            )
    # 三对必须是逐像素镜像。
    # 注意 WebP 是**有损**的：镜像后重新编码，两边不会逐字节相等（实测每帧平均差 ≤0.9/255），
    # 所以比对用容差，而不是 `array_equal`。
    for a, b in (("down_left", "down_right"), ("up_left", "up_right"), ("left", "right")):
        still_a = np.asarray(load_still(a), dtype=np.int16)
        still_b = np.asarray(load_still(b), dtype=np.int16)
        still_diff = float(np.abs(still_a[:, ::-1] - still_b).mean())
        if still_diff > MIRROR_MEAN_DIFF:
            problems.append(f"{SLUG} {a}:{b}: 静态图不是镜像（平均差 {still_diff:.2f}）")
        sheet_a = load_sheet(a)
        sheet_b = load_sheet(b)
        worst = 0.0
        for index in range(FRAMES):
            box = (index * FRAME_W, 0, (index + 1) * FRAME_W, FRAME_H)
            fa = np.asarray(sheet_a.crop(box), dtype=np.int16)
            fb = np.asarray(sheet_b.crop(box).transpose(Image.FLIP_LEFT_RIGHT), dtype=np.int16)
            worst = max(worst, float(np.abs(fa - fb).mean()))
        if worst > MIRROR_MEAN_DIFF:
            problems.append(f"{SLUG} {a}:{b}: 行走 sheet 不是逐帧镜像（平均差 {worst:.2f}）")
    return problems


def check() -> dict:
    entries = {direction: measure(direction) for direction in DIRS}
    return {
        "slug": SLUG,
        "frameWidth": FRAME_W,
        "directions": entries,
        "normalized": list(NORMALIZE_DIRS),
        "thresholds": {
            "frameWidthDev": MAX_FRAME_WIDTH_DEV,
            "headWidthDev": MAX_HEAD_BAND_DEV,
            "clamp": [CLAMP_LO, CLAMP_HI],
            "medianToStill": list(MEDIAN_TO_STILL),
        },
        "violations": violations_of(entries),
    }


# ---------------------------------------------------------------- 自检


def self_test() -> dict:
    """把「坏素材」喂给同一套判定，证明护栏会红（不是嘴上说会红）。"""
    cases: list[dict] = []

    # 1) 静态图被横向压扁（= 254 之前 down_left 的 0.294 那种）：比例 + 「不得比侧面窄」两条都要报。
    entries = {direction: measure(direction) for direction in DIRS}
    squashed = {key: dict(value) for key, value in entries.items()}
    squashed["down_left"] = dict(squashed["down_left"])
    squashed["down_left"]["stillRatio"] = 0.294
    squashed["down_left"]["stillWidth"] = 109
    problems = [p for p in violations_of(squashed) if "down_left" in p]
    cases.append(
        {
            "case": "squashedStill",
            "description": "前斜向静态图被压到 0.294（254 之前的病）",
            "problems": problems,
            "detected": len(problems) >= 1,
        }
    )

    # 2) 逐帧系数不归一（= 归一化之前那版 sheet）：造一张摆动 26% 的 sheet。
    frames = sheet_frames(load_sheet("up"))
    source = Image.new("RGBA", (FRAME_W * FRAMES, FRAME_H), (0, 0, 0, 0))
    for index, frame in enumerate(frames):
        scale = 0.80 + 0.40 * (0.5 + 0.5 * np.sin(index / FRAMES * 4 * np.pi))
        warped = warp_width(frame, float(scale))
        source.paste(Image.fromarray(warped.astype(np.uint8), "RGBA"), (index * FRAME_W, 0))
    widths = [content_width(np.asarray(source.crop((i * FRAME_W, 0, (i + 1) * FRAME_W, FRAME_H)),
                                             dtype=np.int16)[..., 3]) for i in range(FRAMES)]
    dev = max_dev(widths)
    cases.append(
        {
            "case": "noNormalize",
            "description": "帧宽摆动 26% 的未归一化 sheet",
            "frameWidthDev": round(dev, 4),
            "detected": dev > MAX_FRAME_WIDTH_DEV,
        }
    )

    # 3) 整帧缩放（含头）：头被一起拉宽 → 头部带护栏必须报。
    source = Image.new("RGBA", (FRAME_W * FRAMES, FRAME_H), (0, 0, 0, 0))
    for index, frame in enumerate(frames):
        scale = 0.85 + 0.30 * (0.5 + 0.5 * np.sin(index / FRAMES * 4 * np.pi))
        canvas = Image.fromarray(frame.astype(np.uint8), "RGBA")
        new_w = max(1, int(round(FRAME_W * scale)))
        scaled = canvas.resize((new_w, FRAME_H), Image.LANCZOS)
        out = Image.new("RGBA", (FRAME_W, FRAME_H), (0, 0, 0, 0))
        out.alpha_composite(scaled, ((FRAME_W - new_w) // 2, 0))
        source.paste(out, (index * FRAME_W, 0))
    heads = [head_band_width(np.asarray(source.crop((i * FRAME_W, 0, (i + 1) * FRAME_W, FRAME_H)),
                                          dtype=np.int16)[..., 3]) for i in range(FRAMES)]
    head_dev = max_dev(heads)
    cases.append(
        {
            "case": "headStretched",
            "description": "整帧缩放（含头）→ 头部带摆动超标",
            "headWidthDev": round(head_dev, 4),
            "detected": head_dev > MAX_HEAD_BAND_DEV,
        }
    )
    return {"cases": cases, "detected": all(case["detected"] for case in cases)}


# ---------------------------------------------------------------- CLI


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true", help="体检（超标 exit 1）")
    parser.add_argument("--apply", action="store_true", help="换前斜向 + 后斜向加宽 + 受限归一化")
    parser.add_argument("--swap-diagonals", action="store_true", help="只做第 1 步")
    parser.add_argument("--widen", action="store_true", help="只做第 2 步")
    parser.add_argument("--normalize", action="store_true", help="只做第 3 步")
    parser.add_argument("--dirs", default="", help="--normalize 只做这些方向（逗号分隔，默认 NORMALIZE_DIRS）")
    parser.add_argument("--force", action="store_true", help="忽略幂等保护")
    parser.add_argument("--json", action="store_true")
    parser.add_argument("--self-test", action="store_true")
    args = parser.parse_args()

    if args.self_test:
        result = self_test()
        print(json.dumps(result, ensure_ascii=False) if args.json else result)
        return 0 if result["detected"] else 1

    log: list[str] = []
    if args.apply or args.swap_diagonals:
        log += swap_diagonals(force=args.force)
    if args.apply or args.widen:
        log += widen_back_diagonals(force=args.force)
    if args.apply or args.normalize:
        targets = tuple(item.strip() for item in args.dirs.split(",") if item.strip()) or NORMALIZE_DIRS
        for direction in targets:
            info = normalize_sheet(direction)
            log.append(
                f"[{'ok' if info['written'] else '--'}] {SLUG}_{direction}: 目标宽 {info['targetWidth']}"
                f" 中位 {info['medianBefore']}→{info['medianAfter']}"
                f" 帧宽摆动 {info['widthDevBefore'] * 100:.1f}%→{info['widthDevAfter'] * 100:.1f}%"
                f" 头带摆动 {info['headDevBefore'] * 100:.1f}%→{info['headDevAfter'] * 100:.1f}%"
                f" 系数 {info['minScale']:.3f}–{info['maxScale']:.3f}"
                f"（clamp {info['clampedFrames']} 帧）"
            )

    result = check()
    if args.json:
        if log:
            print("\n".join(log), file=sys.stderr)
        print(json.dumps(result, ensure_ascii=False))
    else:
        if log:
            print("\n".join(log))
            print()
        for direction in DIRS:
            entry = result["directions"][direction]
            print(
                f"[{direction:11s}] 静态 {entry['stillWidth']:3d}×{entry['stillHeight']} = {entry['stillRatio']:.3f}"
                f"（目标 {entry['ratioBand'][0]:.2f}–{entry['ratioBand'][1]:.2f}）"
                f" | 走帧宽 中位 {entry['frameWidthMedian']:3d}"
                f" {entry['frameWidthMin']:3d}–{entry['frameWidthMax']:3d}"
                f" 摆动 {entry['frameWidthDev'] * 100:4.1f}%"
                f" | 头带摆动 {entry['headWidthDev'] * 100:4.1f}%"
                f" | 中位/静态 {entry['medianToStill']:.3f}"
                f" | 脚底 {entry['footBottomMin']}–{entry['footBottomMax']}"
            )
        if result["violations"]:
            print("\n[fail] 比例自检不通过：")
            print("\n".join(f"  - {item}" for item in result["violations"]))
        else:
            print("\n[ok] 比例自检通过")
    return 1 if result["violations"] else 0


if __name__ == "__main__":
    raise SystemExit(main())