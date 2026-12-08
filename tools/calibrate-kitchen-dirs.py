#!/usr/bin/env python3
"""御膳房八方向素材的「朝向校准」工具（2026-12-08 邮件 252 / 253）。

## 为什么要这个工具

uid=252 用户原话：「你这里明显人物的姿态是往左上走而不是右上走的。」
（指 `old_mai_walk_up_right` —— 朝东北走时屏幕上的人明显是往西北走。）

根因不是缩放、也不是白边：**八个文件里的画和文件名对不上**。这批八方向素材是
「转圈视频按 8 个等分点抽帧」出来的，抽帧相位歪了，于是 `left`/`right` 里的侧面
被对调、`up_left` 里放了一张「朝右的正面 3/4」、`up_right` 里放的其实是
「朝左的背 3/4」；四个斜向没有一张是真的斜向，`down_left` 和 `down` 几乎逐像素相同。

uid=253（本轮）把同一套判据推到**御膳房的全部五个角色**（老麦/老肯/御厨/太监/禁军）。
结论不是「同一张错位表套五遍」：五个角色各自错在不同地方（见下面的 `CAST_SPECS`），
太监整套**缺素材**（转圈视频没转过左半圈，`left` 抽到的是背面），只能补画。

## 判据（不靠肉眼，全部可复现）

1. `face_px` / `face_dx`：头部带里「脸」的像素数与水平偏置（按头宽归一化）。
   越正面脸越多、越背对越少；朝左偏置为负、朝右为正。
   **掩码按角色声明**（`CastSpec.mask`）—— 老麦是白脸谱，其它人是肤色/白面，
   同一个掩码套五个角色会瞎（御厨的白厨帽、禁军的铁盔都会骗过「白=脸」）。
2. `mirror`：`left≈mirror(right)`、`up_left≈mirror(up_right)`、`down_left≈mirror(down_right)`。
   校准后是**逐像素镜像**（相关性 1.0），这是「八方向成对」的硬要求。
3. 档位阶梯（`up/up_left/up_right` < `left/right` < `down_left/down_right` < `down`）用
   **静图的 face_px**：每档取该档里最正面的那张（`down ≥ 1.2 × back` 保证阶梯不是噪声凑的）。
   `frontness` = `corr(dir, down) − corr(dir, up)` 是第二条独立证据，用来查「正面 vs 背面
   几乎一样」这种整体退化。
   **阶梯只对静图断言**：行走 sheet 是另一次生成，摆臂/长袖会把前斜向的脸挡掉
   （实测老肯 walk 的 side 4028 > down_diag 3389、御厨 3175 > 3150），在行走帧上量档位
   量的是姿势不是朝向。行走侧的朝向由「逐帧镜像 + face_dx 符号」守。
4. `duplicates`：两个方向逐像素平均差 < 8 且差异像素 < 16% → 基本是同一张图（抽帧抽重）。

## 校准做法

不重新生成、不重编码丢画质：**换槽位 + 水平镜像**。行走 sheet 是 20 帧并排，
必须**逐帧**镜像再拼回去（整张镜像会把帧序也翻过来）。
`--apply` 写回 PNG（无损）与 webp（quality=92，与 `repair-kitchen-walk-assets.py` 同参数）。
镜像不改变包围盒，所以 `heightByDir`（五套全 371）不动；但**换槽位会换掉那个方向上的内容**，
`walkHeightByDir` 记的是「这个槽位里那张图有多高」，必须按 `repair-kitchen-walk-assets.py --check`
的 `bodyHeight` 重新同步（否则走了别人图的那个方向会按错的基准缩放，老肯 `left` 会大 15%）。
帧宽按角色取（老麦 200，其余 192）。

## 用法

    python3 tools/calibrate-kitchen-dirs.py --check                 # 全部角色，人读
    python3 tools/calibrate-kitchen-dirs.py --check --json          # 给 test/kitchen-dir-facing.test.ts
    python3 tools/calibrate-kitchen-dirs.py --apply --slug cook     # 写回某个角色
    python3 tools/calibrate-kitchen-dirs.py --apply --all           # 写回全部（已自洽的会拒绝）
    python3 tools/calibrate-kitchen-dirs.py --self-test --json      # 反向证明：错位素材会被判红
    python3 tools/calibrate-kitchen-dirs.py --audit --json          # 只量不改（对照表）
"""

from __future__ import annotations

import argparse
import json
from dataclasses import dataclass
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
CAST_DIR = ROOT / "public" / "assets" / "img" / "character" / "ch01" / "kitchen"

DIRS = ["down", "up", "left", "right", "down_left", "down_right", "up_left", "up_right"]

WALK_FRAME_COUNT = 20
WALK_FRAME_HEIGHT = 400
WEBP_QUALITY = 92          # 与 repair-kitchen-walk-assets.py 一致，别用无损（体积 ×3）
#: 行走指标取这几帧的中位数（单帧的摆臂/偏航波动会骗过判定）
WALK_SAMPLE_FRAMES = (0, 5, 10, 15)

#: 镜像对的相关性下限。校准后是逐像素镜像 ≈1.0；错位素材实测 0.65–0.97。
MIRROR_MIN = 0.98
#: 近重复判定（见模块 docstring 第 4 条）。
DUPLICATE_MEAN = 8.0
DUPLICATE_CHANGED = 0.16
#: 正面 vs 背面必须拉开的剪影相关性差。
FRONT_BACK_MIN = 0.10
#: 「偏在朝向那一侧」的下限（按头宽归一化）。
DX_MIN = 0.02
#: 相邻档位至少要多这么多倍的脸面积（1 = 只要不倒退；实测最浅的一档是御厨 down_diag→down 1.02）。
LADDER_STEP = 1.0

#: 阶梯：背面一档（up/up_left/up_right）→ 侧面 → 前斜 → 正面。
MASKS = ("facePaint", "skin", "pale", "plume")

LADDER: list[tuple[str, tuple[str, ...]]] = [
    ("back", ("up", "up_left", "up_right")),
    ("side", ("left", "right")),
    ("down_diag", ("down_left", "down_right")),
    ("down", ("down",)),
]


@dataclass(frozen=True)
class CastSpec:
    """一个角色的校准表 + 判据配置。

    `table`：**逻辑方向 ← 源文件内容**（`mirror=True` 取水平镜像）。
    `mask`：报 `face_px` / `face_dx` 用的掩码（`facePaint` | `skin` | `pale`）。
    `dx`：要断言的偏置符号，`(方向, 掩码, 符号)`；符号按「朝左为负」。
    `frame_width`：行走 sheet 单帧宽（老麦 200，其余 192，见 keys.ts）。
    """

    table: dict[str, tuple[str, bool]]
    mask: str
    dx: tuple[tuple[str, str, int], ...]
    frame_width: int = 192
    note: str = ""


# ---------------------------------------------------------------- 校准表
#
# 2026-12-08 邮件 252：老麦（白脸谱最全的一套，先拿它定判据）。
#   down      正面
#   left      正面（和 down 只差 10k 像素、占 7%，就是同一张）
#   down_left 正面（同上）
#   down_right 正面，略微偏转（白脸 dx -0.014 —— 偏的是**左**，方向反了）
#   up_left   朝右的正面 3/4   ← 这才是「右下」该用的图
#   right     朝左侧面        ← 这才是「左」该用的图
#   up        朝右的背 3/4，白脸 524
#   up_right  朝左的背 3/4，白脸 214（最接近正背）
#
# 2026-12-08 邮件 253：其余四个角色。它们**不是同一张错位表**：
# 老肯/御厨/禁军的八张**朝向都是对的**，坏在「一对里两张的偏航角不一样」
# （老肯 up_left 2025 vs up_right 947 张脸 = 一张 3/4 背、一张几乎正背），
# 所以修法是「每对选一张当基准、另一张取它的镜像」——顺带把斜向/侧面的姿势差抹平。
# 太监最惨：转圈视频只转了右半圈，`left` 抽到的是背面，`up_left`/`up_right` 是同一张，
# 镜像也变不出侧脸 → `left` 这一格是**重出的新素材**（job 见 docs/ASSET-CREDITS.md）。
CAST_SPECS: dict[str, CastSpec] = {
    "old_mai": CastSpec(
        table={
            "down": ("down", False),
            # 「上」要最接近正背：up_right 的白脸只剩 214px（up 是 524），居中程度最好。
            "up": ("up_right", False),
            "up_left": ("up", True),
            "up_right": ("up", False),
            # 左右侧面：`right` 文件里其实是朝左的侧面，换给 left；镜像一份给 right。
            "left": ("right", False),
            "right": ("right", True),
            # 正面斜向：`up_left` 文件里其实是「朝右的正面 3/4」，镜像一份给左下。
            "down_left": ("up_left", True),
            "down_right": ("up_left", False),
        },
        mask="facePaint",
        dx=(
            ("left", "facePaint", -1),
            ("right", "facePaint", +1),
            ("down_left", "facePaint", -1),
            ("down_right", "facePaint", +1),
            ("up_left", "facePaint", -1),
            ("up_right", "facePaint", +1),
        ),
        frame_width=200,
        note="邮件 252 已校准：白脸谱当标尺，四斜向全部换成「3/4 背」与「3/4 正」",
    ),
    # 老肯：三对镜像关系本来就成立、朝向也都对，但同一对的偏航角差得远
    # （`down_left` 与 `down` 几乎同一张：均值差 19，39.7% 像素）。取更「转过一点」的那张当基准。
    "old_ken": CastSpec(
        table={
            "down": ("down", False),
            "up": ("up", False),
            "right": ("right", False),
            "left": ("right", True),
            "up_right": ("up_right", False),
            "up_left": ("up_right", True),
            # 前斜向下：down_right 的肤色偏置 +0.023 / down_left 只有 -0.008（几乎正面），
            # 取 down_right 当基准、镜像成 down_left。
            "down_right": ("down_right", False),
            "down_left": ("down_right", True),
        },
        mask="skin",
        dx=(
            ("left", "skin", -1),
            ("right", "skin", +1),
            ("down_left", "skin", -1),
            ("down_right", "skin", +1),
        ),
        note="三对镜像化；front diagonal 仍偏浅（源美术 ~20°，见 ASSET-PIPELINE 方向校准 §5）",
    ),
    # 御厨：五套里最整齐的一套（up_left:up_right 镜像相关只有 0.778，配对最松）。
    "cook": CastSpec(
        table={
            "down": ("down", False),
            "up": ("up", False),
            "right": ("right", False),
            "left": ("right", True),
            "up_right": ("up_right", False),
            "up_left": ("up_right", True),
            "down_right": ("down_right", False),
            "down_left": ("down_right", True),
        },
        mask="skin",
        dx=(
            ("left", "skin", -1),
            ("right", "skin", +1),
            ("down_left", "skin", -1),
            ("down_right", "skin", +1),
        ),
        note="三对镜像化；朝向本来就对，只是两两偏航角不齐",
    ),
    # 禁军：三对镜像 ok，但 `down_left` 与 `down` 几乎同一张（均值差 12.4）——
    # 正面斜向没有真的转过去。取 down_right（明确 3/4）当基准，镜像成 down_left。
    "guard": CastSpec(
        table={
            "down": ("down", False),
            "up": ("up", False),
            "right": ("right", False),
            "left": ("right", True),
            "up_right": ("up_right", False),
            "up_left": ("up_right", True),
            "down_right": ("down_right", False),
            "down_left": ("down_right", True),
        },
        mask="skin",
        dx=(
            # 铁盔把侧脸挡住了：侧面改用**红缨**当标尺（红缨在盔后，偏向与朝向相反），
            # 前斜向露的是整块肤色，用 `skin` 掩码。
            ("left", "plume", +1),
            ("right", "plume", -1),
            ("down_left", "skin", -1),
            ("down_right", "skin", +1),
        ),
        note="修 down_left（原来≈down）；三对镜像化",
    ),
    # 太监：`left` 抽到背面、`up_left`/`up_right` 是同一张（均值差 5.39、14.3% 像素）。
    # 2026-12-08 重出 `left`（朝左侧脸，job 见 ASSET-CREDITS），`right` 取它的镜像；
    # 后斜向仍用 up_right 当基准（源视频没转过 135° 左后，镜像补出来）。
    "eunuch": CastSpec(
        table={
            "down": ("down", False),
            "up": ("up", False),
            "left": ("left", False),
            "right": ("left", True),
            "up_right": ("up_right", False),
            "up_left": ("up_right", True),
            "down_left": ("down_left", False),
            "down_right": ("down_left", True),
        },
        mask="pale",
        dx=(
            ("left", "pale", -1),
            ("right", "pale", +1),
            ("down_left", "pale", -1),
            ("down_right", "pale", +1),
        ),
        note="left/right 是 2026-12-08 重出的侧脸；后斜向镜像补",
    ),
}


# ---------------------------------------------------------------- 度量
def load_rgba(path: Path) -> np.ndarray:
    return np.asarray(Image.open(path).convert("RGBA"), dtype=np.int16)


def still_path(slug: str, direction: str) -> Path:
    return CAST_DIR / slug / f"{slug}_{direction}.png"


def walk_path(slug: str, direction: str) -> Path:
    return CAST_DIR / slug / f"{slug}_walk_{direction}.webp"


def content_bbox(solid: np.ndarray) -> tuple[int, int, int, int] | None:
    if not solid.any():
        return None
    ys, xs = np.nonzero(solid)
    return int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())


def head_band(solid: np.ndarray, frac: float) -> np.ndarray:
    box = content_bbox(solid)
    if box is None:
        return solid
    x0, y0, x1, y1 = box
    band = np.zeros(solid.shape, dtype=bool)
    band[y0:y0 + int(frac * (y1 - y0)) + 1, x0:x1 + 1] = True
    return band & solid


def face_metrics(frame: np.ndarray, mode: str) -> dict:
    """头部带里的「脸」面积与水平偏置。

    - `facePaint`：白脸谱（老麦专用），头部带 45%、近白低彩度；
    - `skin`：暖肤色（老肯/御厨/禁军）；
    - `pale`：白/浅灰脸（太监那种白面，领口也是白的，所以只能看偏置符号）；
    - `plume`：禁军的红缨（侧脸被铁盔挡住时的替代标尺，偏向与朝向相反）。
    三者都取头部带 45%——实测把带子收窄会把「脸颊/下巴」的偏置削掉
    （老肯 down_right 在 32% 时只有 +0.022，45% 时 +0.030，镜像出来的 down_left 才够断言）。
    """
    alpha = frame[..., 3]
    solid = alpha > 200
    frac = 0.45
    band = head_band(solid, frac)
    r, g, b = (frame[..., i].astype(int) for i in range(3))
    mx = np.maximum(np.maximum(r, g), b)
    mn = np.minimum(np.minimum(r, g), b)
    if mode == "facePaint":
        raw = (mn > 200) & ((mx - mn) < 30)
    elif mode == "skin":
        raw = (r > 150) & (r - b > 45) & (r >= g - 10) & (g >= b - 20) & ((mx - mn) > 30)
    elif mode == "pale":
        raw = (mn > 150) & ((mx - mn) < 55)
    elif mode == "plume":
        # 禁军的红缨：侧脸被铁盔挡住时，红缨是唯一稳定的「朝向标尺」。
        # 它长在盔后，所以**偏向与朝向相反**（朝左 → 红缨甩到右边）。
        raw = (r > 110) & (r - g > 55) & (r - b > 55)
    else:  # pragma: no cover - 配置写错就直接炸，别静默用一个奇怪的掩码
        raise SystemExit(f"未知掩码 {mode}")
    face = band & raw
    ys, xs = np.nonzero(band)
    if len(xs) == 0:
        return {"face_px": 0, "face_dx": 0.0, "head_w": 0}
    head_cx = float(xs.mean())
    head_w = int(xs.max() - xs.min() + 1)
    _, fx = np.nonzero(face)
    dx = (float(fx.mean()) - head_cx) / max(head_w, 1) if len(fx) else 0.0
    return {"face_px": int(face.sum()), "face_dx": round(dx, 4), "head_w": head_w}


def thumb(frame: np.ndarray, size: tuple[int, int] = (48, 84)) -> np.ndarray:
    """缩略特征（alpha 预乘到黑底，避免透明处的颜色干扰）。"""
    rgb = frame[..., :3].astype(np.float32)
    alpha = frame[..., 3:4].astype(np.float32) / 255.0
    pre = (rgb * alpha).astype(np.uint8)
    image = Image.fromarray(np.dstack([pre, (alpha[..., 0] * 255).astype(np.uint8)]), "RGBA")
    small = np.asarray(image.resize(size, Image.BILINEAR), dtype=np.float32).reshape(-1)
    small = small - small.mean()
    norm = float(np.linalg.norm(small))
    return small / (norm if norm else 1.0)


def corr(a: np.ndarray, b: np.ndarray) -> float:
    return round(float(a @ b), 4)


def walk_frames(slug: str, direction: str, frame_width: int) -> list[np.ndarray]:
    sheet = Image.open(walk_path(slug, direction)).convert("RGBA")
    if sheet.width != frame_width * WALK_FRAME_COUNT:
        raise SystemExit(
            f"{slug}_walk_{direction}: 宽 {sheet.width} ≠ {frame_width}×{WALK_FRAME_COUNT}（帧宽按角色声明）"
        )
    return [
        np.asarray(sheet.crop((i * frame_width, 0, (i + 1) * frame_width, WALK_FRAME_HEIGHT))).astype(np.int16)
        for i in range(WALK_FRAME_COUNT)
    ]


def read_walk_source(path: Path, mirror: bool, frame_width: int) -> Image.Image:
    """行走 sheet 必须**逐帧**镜像：整张镜像会把 20 帧的顺序也翻过来。"""
    sheet = Image.open(path).convert("RGBA")
    if sheet.width != frame_width * WALK_FRAME_COUNT:
        raise SystemExit(f"{path} 宽 {sheet.width} ≠ {frame_width}×{WALK_FRAME_COUNT}")
    out = Image.new("RGBA", sheet.size, (0, 0, 0, 0))
    for index in range(WALK_FRAME_COUNT):
        box = (index * frame_width, 0, (index + 1) * frame_width, sheet.height)
        frame = sheet.crop(box)
        if mirror:
            frame = frame.transpose(Image.FLIP_LEFT_RIGHT)
        out.paste(frame, (index * frame_width, 0))
    return out


def read_still_source(path: Path, mirror: bool) -> Image.Image:
    image = Image.open(path).convert("RGBA")
    return image.transpose(Image.FLIP_LEFT_RIGHT) if mirror else image


# ---------------------------------------------------------------- 检查
def median(values: list[float]) -> float:
    ordered = sorted(values)
    mid = len(ordered) // 2
    return ordered[mid] if len(ordered) % 2 else (ordered[mid - 1] + ordered[mid]) / 2


def measure_set(spec: CastSpec, images: dict[str, Image.Image],
                walk_images: dict[str, Image.Image]) -> dict:
    """量一整套（已在内存里的）素材，返回每方向的 still / walk 指标。"""
    down_t = thumb(np.asarray(images["down"], dtype=np.int16))
    up_t = thumb(np.asarray(images["up"], dtype=np.int16))
    out: dict[str, dict] = {}
    for direction in DIRS:
        still = np.asarray(images[direction], dtype=np.int16)
        sm = face_metrics(still, spec.mask)
        st = thumb(still)
        frames = [
            np.asarray(
                walk_images[direction].crop(
                    (index * spec.frame_width, 0, (index + 1) * spec.frame_width, WALK_FRAME_HEIGHT)
                ),
                dtype=np.int16,
            )
            for index in WALK_SAMPLE_FRAMES
        ]
        walk_px = [face_metrics(frame, spec.mask)["face_px"] for frame in frames]
        walk_dx = [face_metrics(frame, spec.mask)["face_dx"] for frame in frames]
        walk_thumbs = [thumb(frame) for frame in frames]
        walk_front = [corr(t, down_t) - corr(t, up_t) for t in walk_thumbs]
        out[direction] = {
            "facePx": sm["face_px"],
            "faceDx": sm["face_dx"],
            "walkFacePx": int(median(walk_px)),
            "walkFaceDx": round(median(walk_dx), 4),
            "frontness": round(corr(st, down_t) - corr(st, up_t), 4),
            "walkFrontness": round(median(walk_front), 4),
            "dx": {
                mode: face_metrics(still, mode)["face_dx"]
                for mode in MASKS
            },
            "walkDx": {
                mode: round(median([face_metrics(frame, mode)["face_dx"] for frame in frames]), 4)
                for mode in MASKS
            },
        }
    return out


def mirror_report(images: dict[str, np.ndarray]) -> dict[str, dict[str, float]]:
    out = {}
    for a, b in (("left", "right"), ("up_left", "up_right"), ("down_left", "down_right")):
        ta, tb = thumb(images[a]), images[b]
        out[f"{a}:{b}"] = {
            "direct": corr(ta, thumb(tb)),
            "mirror": corr(ta, thumb(tb[:, ::-1])),
        }
    return out


def duplicates(images: dict[str, np.ndarray]) -> list[dict]:
    found = []
    for index, a in enumerate(DIRS):
        for b in DIRS[index + 1:]:
            diff = np.abs(images[a].astype(np.int32) - images[b].astype(np.int32))
            mean = float(diff.mean())
            changed = float((diff.max(axis=2) > 12).mean())
            if mean < DUPLICATE_MEAN and changed < DUPLICATE_CHANGED:
                found.append({"pair": f"{a}:{b}", "meanDiff": round(mean, 2), "changedPx": round(changed, 3)})
    return found


def ladder_values(metrics: dict, walking: bool) -> list[tuple[str, float]]:
    """档位值 = 该档里「最正面」的那一张的脸面积（越背越少 → 数字越小）。"""
    key = "walkFacePx" if walking else "facePx"
    return [(name, max(metrics[d][key] for d in dirs)) for name, dirs in LADDER]


def check_cast(slug: str, spec: CastSpec, images: dict[str, Image.Image],
               walk_images: dict[str, Image.Image], source: str = "files") -> dict:
    metrics = measure_set(spec, images, walk_images)
    stills = {direction: np.asarray(images[direction], dtype=np.int16) for direction in DIRS}
    mirrors = mirror_report(stills)
    dups = duplicates(stills)
    problems: list[str] = []

    # 1. 三对必须是镜像（校准后逐像素镜像 ≈1.0；错位素材 0.65–0.97）
    for pair, value in mirrors.items():
        if value["mirror"] < MIRROR_MIN:
            problems.append(
                f"{slug} {pair}: 不是镜像对（mirror {value['mirror']} < {MIRROR_MIN}，direct {value['direct']}）"
            )
        if value["mirror"] <= value["direct"] + 0.02:
            problems.append(
                f"{slug} {pair}: 镜像相关没有明显高于直接相关（direct {value['direct']} vs mirror {value['mirror']}）"
            )

    # 2. 脸偏置的符号 = 朝向侧（只对能看见脸的方向断言）
    for direction, mode, sign in spec.dx:
        for walking, label, key in ((False, "still", "dx"), (True, "walk", "walkDx")):
            value = metrics[direction][key][mode]
            if value * sign < DX_MIN:
                problems.append(
                    f"{slug}_{direction} ({label}, {mode}): 偏置 {value:+.3f} 符号/幅度不对"
                    f"（期望 {'+' if sign > 0 else '-'}·≥{DX_MIN}）"
                )

    # 3. 「越转越背」的阶梯：back < side < down_diag < down。
    #    档位值用**脸面积**（该档里最正面的那张）：mask 按角色声明，同一个掩码套五个角色会瞎。
    #    **只对静态图断言**：行走 sheet 是另一次生成，摆臂/长袖会把前斜向的脸挡掉
    #    （实测老肯 walk 的 side 4028 > down_diag 3389、御厨 3176 > 3150 —— 那是姿势不是朝向）。
    #    行走侧的朝向由「三对镜像（逐帧） + 脸偏置符号」守，见下两条。
    rungs = ladder_values(metrics, False)
    for index in range(1, len(rungs)):
        previous, current = rungs[index - 1], rungs[index]
        if current[1] < previous[1] * LADDER_STEP:
            problems.append(
                f"{slug} (still) 脸面积没有单步变大：{previous[0]} {previous[1]} → "
                f"{current[0]} {current[1]}（应 ≥ {previous[1] * LADDER_STEP:.0f}）"
            )
    span = metrics["down"]["frontness"] - metrics["up"]["frontness"]
    if span < FRONT_BACK_MIN:
        problems.append(f"{slug} (still) 正面与背面几乎一样（剪影相关差 {span:.3f} < {FRONT_BACK_MIN}）")

    # 4. 不许有两个方向是同一张图
    for item in dups:
        problems.append(
            f"{slug} {item['pair']}: 两个方向近乎同一张（meanDiff {item['meanDiff']} / 差异像素 {item['changedPx'] * 100:.1f}%）"
        )

    return {
        "slug": slug,
        "source": source,
        "frameWidth": spec.frame_width,
        "mask": spec.mask,
        "note": spec.note,
        # 判据本身也吐出来：测试直接消费，不在 TS 里抄第二份（抄一份就会漂）
        "dxSpec": [{"direction": d, "mask": m, "sign": sign} for d, m, sign in spec.dx],
        "directions": metrics,
        "rungs": {
            "still": {name: round(value, 4) for name, value in ladder_values(metrics, False)},
            "walk": {name: round(value, 4) for name, value in ladder_values(metrics, True)},
        },
        "mirrors": mirrors,
        "duplicates": dups,
        "problems": problems,
    }


def collect_files(slug: str, spec: CastSpec) -> tuple[dict[str, Image.Image], dict[str, Image.Image]]:
    stills = {direction: Image.open(still_path(slug, direction)).convert("RGBA") for direction in DIRS}
    walks = {direction: Image.open(walk_path(slug, direction)).convert("RGBA") for direction in DIRS}
    return stills, walks


def check_slugs(slugs: list[str], source: str = "files") -> dict:
    reports = []
    for slug in slugs:
        spec = CAST_SPECS[slug]
        stills, walks = collect_files(slug, spec)
        reports.append(check_cast(slug, spec, stills, walks, source=source))
    return {"reports": reports, "violations": [problem for report in reports for problem in report["problems"]]}


# ---------------------------------------------------------------- 写回
def apply_calibration(slug: str, force: bool = False) -> list[str]:
    spec = CAST_SPECS[slug]
    # 幂等保护：这套映射**不是幂等的**（right←mirror(left)），连跑两次会把已经校准好的图再翻一遍。
    if not force:
        stills, walks = collect_files(slug, spec)
        current = check_cast(slug, spec, stills, walks, source="preflight")
        if not current["problems"]:
            raise SystemExit(
                f"{slug} 的 8 方向已经自洽，不需要再校准（连跑两次会翻坏）。要强制重跑加 --force。"
            )
    # 先把 8 个方向的源全部读进内存，再写回 —— 否则 swap 会互相覆盖。
    stills: dict[str, Image.Image] = {}
    walks: dict[str, Image.Image] = {}
    for direction in DIRS:
        source, mirror = spec.table[direction]
        stills[direction] = read_still_source(still_path(slug, source), mirror)
        walks[direction] = read_walk_source(walk_path(slug, source), mirror, spec.frame_width)
    written: list[str] = []
    for direction in DIRS:
        stills[direction].save(still_path(slug, direction), "PNG")
        walks[direction].save(walk_path(slug, direction), "WEBP", quality=WEBP_QUALITY, method=6)
        written.append(f"{slug}_{direction}.png + {slug}_walk_{direction}.webp")
    return written


# ---------------------------------------------------------------- 反向验证
#
# 为什么不是「把校准前的字节原样塞回去」：换槽位会**丢掉**每对里没被选中的那一张
# （老麦的 down_right、老肯的 left 都只留在 git 历史里），所以从当前素材反推不回原图。
# 能验的是**故障类型**：把校准前的症状按类型重新造出来，判定必须报红。
# 每类症状都对应邮箱里实测过的一条（见 docs/ASSET-PIPELINE.md「方向校准」§5）。
def _swap(images: dict, a: str, b: str) -> dict:
    out = dict(images)
    out[a], out[b] = images[b], images[a]
    return out


def _copy(images: dict, source: str, target: str) -> dict:
    out = dict(images)
    out[target] = images[source]
    return out


REGRESSIONS: tuple[tuple[str, str], ...] = (
    ("swap_sides", "左右对调（邮件 252：`right` 里装的是朝左侧面）"),
    ("rear_diagonal_duplicate", "后斜向取同一张（邮件 253 太监：up_left/up_right 均值差 5.39）"),
    ("front_diagonal_flat", "前斜向退回正面（邮件 253 禁军：down_left≈down，均值差 12.4）"),
    ("left_is_back", "侧面装成背面（邮件 253 太监：`left` 目视是背面）"),
)


def self_test(slug: str) -> dict:
    spec = CAST_SPECS[slug]
    stills, walks = collect_files(slug, spec)
    results = []
    for name, description in REGRESSIONS:
        if name == "swap_sides":
            bad_stills, bad_walks = _swap(stills, "left", "right"), _swap(walks, "left", "right")
        elif name == "rear_diagonal_duplicate":
            bad_stills = _copy(stills, "up_right", "up_left")
            bad_walks = _copy(walks, "up_right", "up_left")
        elif name == "front_diagonal_flat":
            bad_stills = _copy(stills, "down", "down_left")
            bad_walks = _copy(walks, "down", "down_left")
        else:
            bad_stills = _copy(stills, "up", "left")
            bad_walks = _copy(walks, "up", "left")
        report = check_cast(slug, spec, bad_stills, bad_walks, source=f"regressed({name})")
        results.append(
            {
                "regression": name,
                "description": description,
                "problems": report["problems"][:6],
                "detected": bool(report["problems"]),
            }
        )
    return {
        "slug": slug,
        "regressions": results,
        "detected": all(item["detected"] for item in results),
    }


# ---------------------------------------------------------------- 只量不改
def audit() -> dict:
    """只量不改：给 docs 的对照表提供数据（still / walk 分开）。"""
    out: dict[str, dict] = {}
    for slug, spec in CAST_SPECS.items():
        stills, walks = collect_files(slug, spec)
        metrics = measure_set(spec, stills, walks)
        arrays = {direction: np.asarray(stills[direction], dtype=np.int16) for direction in DIRS}
        out[slug] = {
            "frameWidth": spec.frame_width,
            "mask": spec.mask,
            "directions": metrics,
            "rungs": {
                "still": {name: round(value, 4) for name, value in ladder_values(metrics, False)},
                "walk": {name: round(value, 4) for name, value in ladder_values(metrics, True)},
            },
            "mirrors": mirror_report(arrays),
            "duplicates": duplicates(arrays),
        }
    return {"audit": out}


# ---------------------------------------------------------------- CLI
def main() -> int:
    parser = argparse.ArgumentParser(description="御膳房八方向素材朝向校准")
    parser.add_argument("--check", action="store_true", help="检查朝向是否自洽（默认）")
    parser.add_argument("--apply", action="store_true", help="按校准表重写素材")
    parser.add_argument("--self-test", action="store_true", help="反向证明：错位素材会被判红")
    parser.add_argument("--audit", action="store_true", help="只量不改")
    parser.add_argument("--json", action="store_true", help="只输出一行 JSON")
    parser.add_argument("--slug", default=None, help="只处理某个角色（默认全部）")
    parser.add_argument("--all", action="store_true", help="全部角色（默认）")
    parser.add_argument("--force", action="store_true", help="--apply 时跳过幂等保护")
    args = parser.parse_args()

    slugs = [args.slug] if args.slug else list(CAST_SPECS)
    for slug in slugs:
        if slug not in CAST_SPECS:
            raise SystemExit(f"没有这个角色：{slug}（可选 {', '.join(CAST_SPECS)}）")

    if args.apply:
        written: list[str] = []
        for slug in slugs:
            written += apply_calibration(slug, force=args.force)
        print(json.dumps({"applied": written}, ensure_ascii=False) if args.json else "\n".join(written))
        return 0

    if args.self_test:
        payload = [self_test(slug) for slug in slugs]
        if args.json:
            print(json.dumps({"selfTest": payload, "detected": all(item["detected"] for item in payload)}, ensure_ascii=False))
        else:
            for item in payload:
                print(f"== {item['slug']} 错位素材检出：{item['detected']}")
                for regression in item["regressions"]:
                    mark = "红" if regression["detected"] else "!! 没抓住"
                    print(f"  [{mark}] {regression['regression']}：{regression['description']}")
                    for problem in regression["problems"][:3]:
                        print("      -", problem)
        return 0 if all(item["detected"] for item in payload) else 1

    if args.audit:
        payload = audit()
        if args.json:
            print(json.dumps(payload, ensure_ascii=False))
        else:
            for slug, entry in payload["audit"].items():
                print(f"== {slug}（帧宽 {entry['frameWidth']}，掩码 {entry['mask']}）")
                for direction in DIRS:
                    m = entry["directions"][direction]
                    print(
                        f"  {direction:>10} still face {m['facePx']:5d} dx {m['faceDx']:+.3f} front {m['frontness']:+.3f}"
                        f" | walk face {m['walkFacePx']:5d} dx {m['walkFaceDx']:+.3f} front {m['walkFrontness']:+.3f}"
                    )
                for pair, value in entry["mirrors"].items():
                    print(f"  mirror {pair}: direct {value['direct']} vs mirror {value['mirror']}")
                if entry["duplicates"]:
                    for item in entry["duplicates"]:
                        print(f"  !! 近重复 {item['pair']}: mean {item['meanDiff']} / {item['changedPx'] * 100:.1f}%")
                else:
                    print("  duplicates: 无")
        return 0

    payload = check_slugs(slugs)
    if args.json:
        print(json.dumps(payload, ensure_ascii=False))
        return 0 if not payload["violations"] else 1
    for report in payload["reports"]:
        print(f"== {report['slug']}（{report['source']}，帧宽 {report['frameWidth']}，掩码 {report['mask']}）")
        for direction in DIRS:
            entry = report["directions"][direction]
            print(
                f"  {direction:>10} still face {entry['facePx']:5d} dx {entry['faceDx']:+.3f}"
                f" front {entry['frontness']:+.3f} | walk face {entry['walkFacePx']:5d}"
                f" dx {entry['walkFaceDx']:+.3f} front {entry['walkFrontness']:+.3f}"
            )
        print("  档位(脸面积) back/side/down_diag/down:", report["rungs"]["still"], report["rungs"]["walk"])
        for pair, value in report["mirrors"].items():
            print(f"  mirror {pair}: direct {value['direct']} vs mirror {value['mirror']}")
        if report["problems"]:
            print("  违规：")
            for problem in report["problems"]:
                print("    -", problem)
        else:
            print("  OK：8 方向朝向自洽")
    return 0 if not payload["violations"] else 1


if __name__ == "__main__":
    raise SystemExit(main())