#!/usr/bin/env python3
"""Q 版主角行走帧整身配色校准（邮件 uid=290「皮肤颜色有明显变化」+ 追加「衣服也有些变色」）。

## 结论与范围

`src/explore/explore-scene.ts` / `src/scenes/ch01-dorm-scene.ts` 用的 Q 版主角：
- 站立：`zhou_q_<dir>.png`（160×400）/ 潜行站立 `crouch/zhou_crouch_<dir>.png`（240×400）；
- 行走：`zhou_q_walk_<dir>.webp`（3360×400，20 帧×168）/ `crouch/zhou_crouch_walk_<dir>.png`（1920×400，8 帧×240）；
- 运行时没有 `setTint`/叠色层（实测 Sprite `tintTopLeft === 0xffffff`），差异来自源素材本身：
  行走帧的皮肤在 CIELAB 中 L 更低、a 更高；整套服饰/头发/描边也比站立图暗、白衬衫偏灰紫、深蓝裤/白鞋偏暗紫。
  修复前（皮肤掩码/固定区域掩码，RGB 均值 vs 站立图）普通 up 皮肤 G −19.4、down 衬衫 −34.4、蓝领条 −34.1、
  裤子 −37.1（G −18.6 / B −34.5）、白鞋 −31.5；单帧最大皮肤 22.09 / 衬衫 35.5 / 领条 36.1 / 裤 38.7 / 鞋 33.8。

每个朝向各自以**该朝向站立图**为基准（不统一全局色号，保留朝上/朝下的天然明暗差），
覆盖普通 8 向 ×20 帧与潜行 8 向 ×8 帧，共 16 个成品。

## 方法（可复现、幂等）

1. **只动实心前景（alpha ≥ 200）里需要调色的像素**：alpha、背景（alpha=0）、半透明边缘/阴影保持原字节。
2. **皮肤**沿用 CIELAB 亮度分位数 + 按亮度分 8 档的 a*/b* 分位数曲线匹配（保留原皮肤容差 2.5 / 3.5），
   并清理皮肤外缘 3px 的绿幕黄绿溢色（只改色度、保留 L 与 alpha）。
3. **其余服饰/头发/描边两段调色**：
   - 非皮肤实心前景整体 Lab 三通道 25 点分位数粗对齐到站立图（解决大色偏并给分类稳定基准）；
   - 在粗对齐后的帧上按「头 0–0.34 / 上身 0.34–0.65 / 腿 0.65–0.86 / 脚 0.86–1（bbox 归一化 y）× 明/蓝/深色」
     拆成 10 个 cell（head、torso_dark/blue/light、legs_outline/light/pants、feet_light/blue/dark）；
   - 每个 cell 分别把 Lab 三通道 25 点分位数映射到站立图同 cell（分位数曲线不重采样，不产生色阶断层）；
   - 各 cell 与皮肤再以站立图同区域 RGB 均值做 ≤3 轮小幅平移（Lab 边缘分布一致≠饱和蓝的 RGB 均值一致）；
4. **编码回读闭环**：WebP q92 的 4:2:0 色度下采样会把小区域均值再拉偏 1–4；对成品解码回读，逐帧在
   skin/hair/shirt/trim/pants/shoes 六个固定区域上做小幅 RGB 补偿直到残差 ≤0.6（PNG 无损走同循环）。alpha 不变。
5. **格式/尺寸/帧数不变**：PNG 仍存 PNG（无损），webp 仍按 `quality=92, method=6`（约 310–385KB）。
6. **幂等**：首次 `--apply` 把改前公共文件原样备份到 `assets-src/character/ch01/q/skin-tone/originals/`，
   之后每次 `--apply` 一律从 originals 读取再生成（不会叠加偏差），重复运行输出逐字节一致；
   manifest v2 记录 originals/outputs sha256 与区域/容差表。

## 用法

    python3 tools/calibrate-zhou-walk-skin.py --check          # 人读：每朝向每帧 6 区域均值/最大偏差 + 格式尺寸
    python3 tools/calibrate-zhou-walk-skin.py --check --json   # 给 test/zhou-walk-skin-tone.test.ts
    python3 tools/calibrate-zhou-walk-skin.py --apply          # 从 originals 重新生成 16 个成品文件 + manifest（约 5 分钟）
    python3 tools/calibrate-zhou-walk-skin.py --apply --only walk
    python3 tools/calibrate-zhou-walk-skin.py --apply --only crouch

`--check` 区域：skin/hair/shirt/trim/pants/shoes 为硬护栏（容差见 REGION_TOLERANCE：皮肤 2.5/3.5，服饰 2.5/5.0），
shoeAccent 为诊断项（部分帧 <20 像素不设阈值）。改了阈值/算法后：先 `--apply`，再 `pnpm assets:scan`，最后 `pnpm check`。
"""

from __future__ import annotations

import argparse
import hashlib
import io
import json
import shutil
import sys
from dataclasses import dataclass
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
PUBLIC_Q = ROOT / "public" / "assets" / "img" / "character" / "ch01" / "q"
PUBLIC_CROUCH = PUBLIC_Q / "crouch"
SRC_DIR = ROOT / "assets-src" / "character" / "ch01" / "q" / "skin-tone"
ORIGINALS = SRC_DIR / "originals"
MANIFEST = SRC_DIR / "manifest.json"

DIRS = ("down", "up", "left", "right", "down_left", "down_right", "up_left", "up_right")

WEBP_QUALITY = 92
WEBP_METHOD = 6
#: 站立 / 行走帧高度统一 400；帧宽分别是 160 / 168（行走 20 帧）与 240 / 240（潜行 8 帧）
FRAME_H = 400
#: 肤色均值容差（RGB 各通道）：整组帧平均与单帧最大绝对值
MEAN_TOL = 2.5
FRAME_TOL = 3.5
#: 整体服饰 / 头发 / 描边容差（RGB 各通道）：整组帧平均与单帧最大绝对值
CLOTH_MEAN_TOL = 2.5
CLOTH_FRAME_TOL = 5.0
#: 实心前景 alpha 下限；alpha < 200 的半透明边缘/阴影保持原样（alpha 也逐字节不变）
SOLID_ALPHA = 200
#: 分区归一化 y 边界（以实心前景 bbox 为基准；站立/行走/潜行三组均适用）
ZONE_HEAD_END = 0.34
ZONE_TORSO_END = 0.65
ZONE_LEGS_END = 0.86
#: 调色 cell（按区域 × 颜色族拆分；位于站立/行走同一部位，但颜色族不同）
CELL_NAMES = (
    "head",
    "torso_dark",
    "torso_blue",
    "torso_light",
    "legs_outline",
    "legs_light",
    "legs_pants",
    "feet_light",
    "feet_blue",
    "feet_dark",
)
#: --check 输出的区域；required=False 的 shoeAccent 仅作诊断（部分帧没有蓝色鞋饰像素）
REGION_NAMES = ("skin", "hair", "shirt", "trim", "pants", "shoes", "shoeAccent")
REQUIRED_REGIONS = ("skin", "hair", "shirt", "trim", "pants", "shoes")
REGION_TOLERANCE = {
    "skin": (MEAN_TOL, FRAME_TOL),
    "hair": (CLOTH_MEAN_TOL, CLOTH_FRAME_TOL),
    "shirt": (CLOTH_MEAN_TOL, CLOTH_FRAME_TOL),
    "trim": (CLOTH_MEAN_TOL, CLOTH_FRAME_TOL),
    "pants": (CLOTH_MEAN_TOL, CLOTH_FRAME_TOL),
    "shoes": (CLOTH_MEAN_TOL, CLOTH_FRAME_TOL),
}

#: 皮肤掩码阈值（与原型实测一致；全部为 sRGB 0–255 空间）
SKIN_ALPHA = 200
SKIN_MIN_R = 100
SKIN_RG = 10  # R - G > 10
SKIN_GB = 8  # G - B > 8
SKIN_RB = 30  # R - B > 30
SKIN_SAT_MIN = 0.1
SKIN_SAT_MAX = 0.8

#: 分位数网格
Q_L = np.linspace(0.0, 1.0, 25)
Q_CHROMA = np.array([0.0, 0.03, 0.10, 0.25, 0.50, 0.75, 0.90, 0.97, 1.0])
L_BINS = 8

#: 绿幕溢色邻域半径（px）
SPILL_RADIUS = 3


# ---------------------------------------------------------------- 数据结构
@dataclass(frozen=True)
class Group:
    name: str
    static_pattern: str
    static_dir: Path
    walk_pattern: str
    walk_dir: Path
    original_subdir: str
    extension: str
    expected_format: str
    static_size: tuple[int, int]
    frame_width: int
    frame_count: int

    def static_path(self, direction: str) -> Path:
        return self.static_dir / self.static_pattern.format(dir=direction)

    def walk_path(self, direction: str) -> Path:
        return self.walk_dir / self.walk_pattern.format(dir=direction)

    def original_path(self, direction: str) -> Path:
        return ORIGINALS / self.original_subdir / self.walk_pattern.format(dir=direction)


GROUPS: tuple[Group, ...] = (
    Group(
        name="walk",
        static_pattern="zhou_q_{dir}.png",
        static_dir=PUBLIC_Q,
        walk_pattern="zhou_q_walk_{dir}.webp",
        walk_dir=PUBLIC_Q,
        original_subdir="walk",
        extension="webp",
        expected_format="WEBP",
        static_size=(160, 400),
        frame_width=168,
        frame_count=20,
    ),
    Group(
        name="crouch",
        static_pattern="zhou_crouch_{dir}.png",
        static_dir=PUBLIC_CROUCH,
        walk_pattern="zhou_crouch_walk_{dir}.png",
        walk_dir=PUBLIC_CROUCH,
        original_subdir="crouch",
        extension="png",
        expected_format="PNG",
        static_size=(240, 400),
        frame_width=240,
        frame_count=8,
    ),
)


# ---------------------------------------------------------------- 颜色空间
def rgb2lab(rgb: np.ndarray) -> np.ndarray:
    """sRGB 0–255 浮点 → CIELAB (D65, L* 0–100, a*/b* 约 -128..127)。"""
    a = np.asarray(rgb, dtype=np.float32) / 255.0
    a = np.where(a > 0.04045, ((a + 0.055) / 1.055) ** 2.4, a / 12.92)
    m = np.array(
        [
            [0.4124564, 0.3575761, 0.1804375],
            [0.2126729, 0.7151522, 0.0721750],
            [0.0193339, 0.1191920, 0.9503041],
        ],
        dtype=np.float32,
    )
    xyz = a @ m.T / np.array([0.95047, 1.0, 1.08883], dtype=np.float32)
    f = np.where(xyz > 0.008856, np.cbrt(np.clip(xyz, 0, None)), 7.787 * xyz + 16.0 / 116.0)
    return np.stack([116.0 * f[..., 1] - 16.0, 500.0 * (f[..., 0] - f[..., 1]), 200.0 * (f[..., 1] - f[..., 2])], axis=-1)


def lab2rgb(lab: np.ndarray) -> np.ndarray:
    """CIELAB → sRGB 0–255 浮点（裁剪到 [0,255]，不量化）。"""
    l, a, b = lab[..., 0], lab[..., 1], lab[..., 2]
    fy = (l + 16.0) / 116.0
    fx = fy + a / 500.0
    fz = fy - b / 200.0

    def finv(t: np.ndarray) -> np.ndarray:
        return np.where(t > 0.206893, t**3, (t - 16.0 / 116.0) / 7.787)

    xyz = np.stack([finv(fx) * 0.95047, finv(fy), finv(fz) * 1.08883], axis=-1)
    m = np.array(
        [
            [3.2404542, -1.5371385, -0.4985314],
            [-0.9692660, 1.8760108, 0.0415560],
            [0.0556434, -0.2040259, 1.0572252],
        ],
        dtype=np.float32,
    )
    rgb = xyz @ m.T
    rgb = np.where(rgb <= 0.0031308, rgb * 12.92, 1.055 * np.power(np.clip(rgb, 0, None), 1.0 / 2.4) - 0.055)
    return np.clip(rgb * 255.0, 0.0, 255.0)


# ---------------------------------------------------------------- 掩码
def skin_mask(rgba: np.ndarray) -> np.ndarray:
    """Q 版平涂的皮肤像素（脸/脖子/手臂/手）布尔掩码；不碰发/衣/眼/描边。"""
    # 注意：公共文件读进来是 uint8；先转 float32，否则 r > g + 10 会在 >245 的亮部回绕。
    rgb = rgba[..., :3].astype(np.float32)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    alpha = rgba[..., 3].astype(np.float32)
    mx = np.maximum(np.maximum(r, g), b)
    mn = np.minimum(np.minimum(r, g), b)
    sat = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1.0), 0.0)
    return (
        (alpha > SKIN_ALPHA)
        & (r > SKIN_MIN_R)
        & (r > g + SKIN_RG)
        & (g > b + SKIN_GB)
        & (r - b > SKIN_RB)
        & (sat > SKIN_SAT_MIN)
        & (sat < SKIN_SAT_MAX)
    )


def _dilate(mask: np.ndarray, radius: int) -> np.ndarray:
    size = 2 * radius + 1
    return np.asarray(Image.fromarray((mask * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(size))) > 0


def spill_mask(rgba: np.ndarray, skin: np.ndarray, radius: int = SPILL_RADIUS) -> np.ndarray:
    """皮肤外缘 3px 内的绿幕黄绿溢色（R≈G、G 远高于 B、偏亮）。"""
    rgb = rgba[..., :3].astype(np.float32)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    alpha = rgba[..., 3].astype(np.float32)
    near = _dilate(skin, radius) & ~skin
    return near & (alpha > 20) & (g - b >= 25) & (r - g <= 30) & (r >= 90)


# ---------------------------------------------------------------- 整体服饰分区
def _y_norm(rgba: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """实心前景（alpha ≥ SOLID_ALPHA）的 bbox 归一化 y（0=头顶，1=脚底）。"""
    solid = rgba[..., 3].astype(np.float32) >= SOLID_ALPHA
    ys = np.where(solid)[0]
    if len(ys) == 0:
        return np.zeros((rgba.shape[0], 1), dtype=np.float32), solid
    y0, y1 = int(ys.min()), int(ys.max())
    h = max(y1 - y0 + 1, 1)
    return ((np.arange(rgba.shape[0], dtype=np.float32)[:, None] - y0) / h), solid


def cell_masks_from_lab(lab: np.ndarray, rgba: np.ndarray) -> dict[str, np.ndarray]:
    """
    把实心、非皮肤前景按「身体分区 × 颜色族」拆成互不重叠的调色 cell。

    分区按 bbox 归一化 y：头 0–0.34 / 上身 0.34–0.65 / 腿 0.65–0.86 / 脚 0.86–1。
    这些边界对站立、普通行走、潜行行走三套同朝向素材都成立，并避免仅靠颜色把
    行走帧里「很暗的深蓝裤子」误判成黑描边；上衣的淡紫/灰阴影也不会被误判成蓝领条。
    """
    L, a, b = lab[..., 0], lab[..., 1], lab[..., 2]
    chroma = np.hypot(a, b)
    yn, solid = _y_norm(rgba)
    skin = skin_mask(rgba) & solid
    foreground = solid & ~skin
    out: dict[str, np.ndarray] = {}

    out["head"] = foreground & (yn < ZONE_HEAD_END)

    torso = foreground & (yn >= ZONE_HEAD_END) & (yn < ZONE_TORSO_END)
    out["torso_dark"] = torso & (L < 35.0) & (chroma < 16.0)
    out["torso_blue"] = torso & ~out["torso_dark"] & (b < -22.0) & (chroma > 28.0) & (L < 82.0)
    out["torso_light"] = torso & ~out["torso_dark"] & ~out["torso_blue"]

    legs = foreground & (yn >= ZONE_TORSO_END) & (yn < ZONE_LEGS_END)
    out["legs_outline"] = legs & (L < 8.0) & (chroma < 12.0)
    out["legs_light"] = legs & ~out["legs_outline"] & (L >= 55.0) & (chroma < 30.0)
    out["legs_pants"] = legs & ~out["legs_outline"] & ~out["legs_light"]

    feet = foreground & (yn >= ZONE_LEGS_END)
    out["feet_light"] = feet & (L >= 55.0) & (chroma < 30.0)
    rest = feet & ~out["feet_light"]
    out["feet_blue"] = rest & (b < -12.0) & (chroma > 18.0)
    out["feet_dark"] = rest & ~out["feet_blue"]

    out["skin"] = skin
    out["solid"] = solid
    return out


def region_masks_from_lab(lab: np.ndarray, cells: dict[str, np.ndarray]) -> dict[str, np.ndarray]:
    """--check 的输出区域（固定像素掩码，用在原图/成品同一批坐标上）。"""
    L, a, b = lab[..., 0], lab[..., 1], lab[..., 2]
    chroma = np.hypot(a, b)
    return {
        "skin": cells["skin"],
        "hair": cells["head"] & (L < 45.0) & (chroma < 26.0),
        "shirt": cells["torso_light"],
        "trim": cells["torso_blue"],
        "pants": cells["legs_pants"],
        "shoes": cells["feet_light"],
        "shoeAccent": cells["feet_blue"],
    }


def _q25(values: np.ndarray) -> np.ndarray:
    return np.quantile(np.asarray(values, dtype=np.float64), Q_L).astype(np.float64)


def _channel_quantile_map(src: np.ndarray, dst_q: np.ndarray) -> np.ndarray:
    """一维单调分位数曲线：src 的 25 点分布 → 目标 25 点分布（无分箱，不产生色阶断层）。"""
    return np.interp(src, _monotone_quantiles(_q25(src), Q_L), np.asarray(dst_q, dtype=np.float64))


def _apply_global_non_skin(lab: np.ndarray, cell_masks: dict[str, np.ndarray], refs: dict) -> np.ndarray:
    """第一段：非皮肤实心前景整体 Lab 三通道分位数粗对齐到站立图（不碰皮肤/背景）。"""
    out = lab.copy()
    whole = cell_masks["solid"] & ~cell_masks["skin"]
    for ch in range(3):
        v = lab[..., ch][whole]
        if len(v) == 0:
            continue
        out[..., ch][whole] = _channel_quantile_map(v, refs["global_ns"]["q"][ch])
    return out


def prep_outfit_references(static_rgba: np.ndarray) -> tuple[dict, dict[str, np.ndarray]]:
    """站立图 → 皮肤参考 + 非皮肤整体参考 + 各 cell 参考 + 各测量区域基准 RGB 均值。"""
    lab = rgb2lab(static_rgba[..., :3].astype(np.float32))
    cells = cell_masks_from_lab(lab, static_rgba)
    refs: dict = {"skin": prep_reference(static_rgba), "global_ns": None, "cells": {}, "regions": {}}
    whole = cells["solid"] & ~cells["skin"]
    if int(whole.sum()) < 500:
        raise RuntimeError("站立图非皮肤前景不足，无法建立整体配色参考")
    refs["global_ns"] = {"n": int(whole.sum()), "q": [_q25(lab[..., ch][whole]) for ch in range(3)]}
    for cell in CELL_NAMES:
        mm = cells[cell]
        if int(mm.sum()) >= 20:
            refs["cells"][cell] = {
                "n": int(mm.sum()),
                "q": [_q25(lab[..., ch][mm]) for ch in range(3)],
                "rgb_mean": static_rgba[..., :3][mm].mean(0).astype(np.float64),
            }
    regions = region_masks_from_lab(lab, cells)
    for name, mm in regions.items():
        n = int(mm.sum())
        refs["regions"][name] = {
            "pixels": n,
            "rgb_mean": (static_rgba[..., :3][mm].mean(0).astype(np.float64) if n > 0 else None),
        }
    return refs, cells


def outfit_masks_for_original(orig_frame: np.ndarray, refs: dict) -> dict[str, np.ndarray]:
    """
    用「原图 + 同一整体粗对齐」推导固定区域掩码（--check 里改前/改后共用同一批像素）。
    仅依赖原件的颜色/几何，结果对同一原图是确定性的；不要求成品已存在。
    """
    lab0 = rgb2lab(orig_frame[..., :3].astype(np.float32))
    cells0 = cell_masks_from_lab(lab0, orig_frame)
    lab1 = _apply_global_non_skin(lab0, cells0, refs)
    cells1 = cell_masks_from_lab(lab1, orig_frame)
    return region_masks_from_lab(lab1, cells1)


def calibrate_outfit_frame(frame_rgba: np.ndarray, refs: dict) -> tuple[np.ndarray, dict]:
    """
    单帧完整调色：皮肤沿用原皮肤曲线；身体其余部分两段调色。
      1) 非皮肤实心前景整体 Lab 三通道 25 点分位数 → 站立图（解决大色偏，给分区分类提供稳定基准）；
      2) 在整体粗对齐后的帧上按 cell（头/上身/腿/脚 × 明/蓝/深色）分别做 Lab 通道分位数
         匹配，并做 RGB 均值对齐（Lab 边缘分布一致不等于饱和蓝的 RGB 均值一致）。
      最后清理皮肤外缘的绿幕溢色；alpha 与所有非实心像素逐字节保持。
    """
    frame = frame_rgba.astype(np.float32)
    if frame.shape[2] != 4:
        raise ValueError("需要 RGBA 帧")
    lab0 = rgb2lab(frame[..., :3])
    cells0 = cell_masks_from_lab(lab0, frame_rgba)
    skin = cells0["skin"]
    if int(skin.sum()) < 100:
        raise RuntimeError("行走帧 skin_mask 只取到 %d 个像素" % int(skin.sum()))
    lab1 = _apply_global_non_skin(lab0, cells0, refs)
    cells1 = cell_masks_from_lab(lab1, frame_rgba)
    out = lab1.copy()
    for cell in CELL_NAMES:
        mm = cells1[cell]
        ref = refs["cells"].get(cell)
        if ref is None or int(mm.sum()) < 12:
            continue
        for ch in range(3):
            out[..., ch][mm] = _channel_quantile_map(lab1[..., ch][mm], ref["q"][ch])

    # 皮肤：沿用已验证的「L 分位数 + 按亮度分档 a/b」算法，保证原皮肤容差。
    skin_result = calibrate_frame(frame_rgba, refs["skin"])
    out[skin] = rgb2lab(skin_result[..., :3].astype(np.float32))[skin]

    # 皮肤外缘绿幕溢色：保留 L、色度取站立图同亮度档肤色中位曲线。
    spill = spill_mask(frame_rgba, skin)
    if spill.any():
        ls = lab0[..., 0][spill]
        out[..., 1][spill] = np.interp(ls, refs["skin"]["Lmed_centers"], refs["skin"]["Lmed_a"])
        out[..., 2][spill] = np.interp(ls, refs["skin"]["Lmed_centers"], refs["skin"]["Lmed_b"])

    rgb = np.clip(lab2rgb(out), 0.0, 255.0).astype(np.float64)
    # RGB 均值对齐：只在每个 cell / 皮肤像素上做小幅整体平移（最多 3 轮），
    # 对齐由站立图同区域算出的 RGB 均值，确保 --check 的 RGB 口径与视觉一致。
    align: list[tuple[np.ndarray, np.ndarray | None]] = [
        (skin, refs["skin"]["rgb_mean"]),
    ]
    for cell in CELL_NAMES:
        mm = cells1[cell]
        ref = refs["cells"].get(cell)
        if ref is not None and int(mm.sum()) >= 12:
            align.append((mm, ref["rgb_mean"]))
    for _ in range(3):
        for mm, target in align:
            if target is None:
                continue
            delta = rgb[mm].mean(0) - target
            if np.abs(delta).max() > 0.01:
                rgb[mm] = np.clip(rgb[mm] - delta, 0.0, 255.0)

    res = np.empty_like(frame_rgba)
    res[..., :3] = np.clip(np.rint(rgb), 0, 255).astype(np.uint8)
    res[..., 3] = frame_rgba[..., 3]
    region_masks = region_masks_from_lab(lab1, cells1)
    context = {
        "region_masks": region_masks,
        "cell_masks": cells1,
        "skin_mask": skin,
        "spill_mask": spill,
    }
    return res, context


def region_metrics(frame_rgba: np.ndarray, masks: dict[str, np.ndarray], refs: dict) -> dict[str, dict]:
    """给定固定区域掩码，量它相对站立图对应区域 RGB 均值的逐通道偏差。"""
    out: dict[str, dict] = {}
    for name in REGION_NAMES:
        mm = masks.get(name)
        n = int(mm.sum()) if mm is not None else 0
        base = refs["regions"][name]["rgb_mean"]
        # 诊断用的鞋蓝饰区域在个别帧/朝向可能只剩几个像素；样本 <20 时不算均值，
        # 避免 1–2 个抗锯齿边缘像素把「区域均值」放大成无意义的 200+。
        if n == 0 or base is None or (name not in REQUIRED_REGIONS and n < 20):
            out[name] = {"pixels": n, "rgb": None, "delta": None}
        else:
            mean = frame_rgba[..., :3][mm].mean(0).astype(np.float64)
            out[name] = {
                "pixels": n,
                "rgb": [round(float(v), 2) for v in mean],
                "delta": [round(float(v), 2) for v in (mean - base)],
            }
    return out


# ---------------------------------------------------------------- 参考分布
def prep_reference(static_rgba: np.ndarray) -> dict:
    """从站立图建立皮肤参考分布：L 分位数、各亮度档 a/b 分位数、亮度→色度中位曲线。"""
    mask = skin_mask(static_rgba)
    if int(mask.sum()) < 200:
        raise RuntimeError("站立图 skin_mask 只取到 %d 个像素，检查素材/阈值" % int(mask.sum()))
    lab = rgb2lab(static_rgba[..., :3].astype(np.float32))
    ls = lab[..., 0][mask]
    a_s = lab[..., 1][mask]
    b_s = lab[..., 2][mask]
    q_l = np.quantile(ls, Q_L)
    bins = []
    for k in range(L_BINS):
        lo, hi = np.quantile(ls, [k / L_BINS, (k + 1) / L_BINS])
        sel = (ls >= lo) & (ls <= hi)
        if int(sel.sum()) < 20:
            continue
        center = float((lo + hi) / 2.0)
        bins.append(
            (
                center,
                np.quantile(a_s[sel], Q_CHROMA),
                np.quantile(b_s[sel], Q_CHROMA),
                float(np.median(a_s[sel])),
                float(np.median(b_s[sel])),
            )
        )
    if len(bins) < 3:
        raise RuntimeError("站立图亮度档不足，无法建立参考")
    centers = np.array([b[0] for b in bins], dtype=np.float32)
    return {
        "mask": mask,
        "rgb_mean": static_rgba[..., :3][mask].mean(0).astype(np.float64),
        "pixel_count": int(mask.sum()),
        "Lq": q_l.astype(np.float64),
        "bins": bins,
        "Lmed_centers": centers,
        "Lmed_a": np.array([b[3] for b in bins], dtype=np.float64),
        "Lmed_b": np.array([b[4] for b in bins], dtype=np.float64),
    }


def _monotone_quantiles(values: np.ndarray, q: np.ndarray) -> np.ndarray:
    """分位数节点等距插值节点做极小扰动，保证 np.interp 的 xp 单调递增。"""
    return np.maximum.accumulate(np.asarray(values, dtype=np.float64) + np.arange(len(q)) * 1e-4)


# ---------------------------------------------------------------- 调色
def calibrate_frame(frame_rgba: np.ndarray, ref: dict) -> np.ndarray:
    """把一帧行走图的皮肤色调整形到站立图参考（只改皮肤 + 邻近绿幕溢色，alpha 原样保留）。"""
    frame = frame_rgba.astype(np.float32)
    if frame.shape[2] != 4:
        raise ValueError("需要 RGBA 帧")
    rgb = frame[..., :3]
    mask = skin_mask(frame)
    if int(mask.sum()) < 100:
        raise RuntimeError("行走帧 skin_mask 只取到 %d 个像素（%s）" % (int(mask.sum()), mask.shape))
    lab = rgb2lab(rgb)
    out = lab.copy()

    # 1) L* 分位数映射：行走帧的亮度分布 → 该朝向站立图
    src_l = lab[..., 0][mask]
    src_q = _monotone_quantiles(np.quantile(src_l, Q_L), Q_L)
    new_l = np.interp(lab[..., 0], src_q, ref["Lq"])
    out[..., 0] = np.where(mask, new_l, lab[..., 0])

    # 2) 按映射后的亮度分档，逐档把 a*/b* 映射到站立图同亮度档的分布
    centers = np.array([b[0] for b in ref["bins"]], dtype=np.float32)
    bounds = (centers[:-1] + centers[1:]) / 2.0
    bin_idx = np.digitize(new_l, bounds)
    for k, (_, qa, qb, med_a, med_b) in enumerate(ref["bins"]):
        sel = mask & (bin_idx == k)
        if int(sel.sum()) < 4:
            if int(sel.sum()) > 0:
                out[..., 1][sel] = med_a
                out[..., 2][sel] = med_b
            continue
        for ch, target_q in ((1, qa), (2, qb)):
            src_vals = lab[..., ch][sel]
            sq = _monotone_quantiles(np.quantile(src_vals, Q_CHROMA), Q_CHROMA)
            out[..., ch][sel] = np.interp(src_vals, sq, target_q)

    # 3) 皮肤外缘的绿幕溢色：保留 L，色度取站立图同亮度的肤色中位曲线
    spill = spill_mask(frame, mask)
    if spill.any():
        ls = lab[..., 0][spill]
        out[..., 1][spill] = np.interp(ls, ref["Lmed_centers"], ref["Lmed_a"])
        out[..., 2][spill] = np.interp(ls, ref["Lmed_centers"], ref["Lmed_b"])

    res = np.empty_like(frame_rgba)
    res[..., :3] = np.clip(np.rint(lab2rgb(out)), 0, 255).astype(np.uint8)
    res[..., 3] = frame_rgba[..., 3]  # alpha 一个字节不改
    return res


# ---------------------------------------------------------------- 读写
def split_frames(sheet: np.ndarray, group: Group) -> list[np.ndarray]:
    expected = (FRAME_H, group.frame_width * group.frame_count, 4)
    if sheet.shape != expected:
        raise ValueError(f"sheet 尺寸 {sheet.shape[:2]} != 期望 {expected[:2]}（{group.name}）")
    return [sheet[:, i * group.frame_width : (i + 1) * group.frame_width] for i in range(group.frame_count)]


def load_rgba(path: Path) -> np.ndarray:
    image = Image.open(path)
    return np.asarray(image.convert("RGBA"), dtype=np.uint8)


def save_sheet(group: Group, sheet: np.ndarray, target: Path) -> None:
    image = Image.fromarray(sheet, "RGBA")
    if group.extension == "webp":
        image.save(target, "WEBP", quality=WEBP_QUALITY, method=WEBP_METHOD)
    else:
        image.save(target, "PNG")


def encode_sheet(group: Group, sheet: np.ndarray) -> bytes:
    image = Image.fromarray(sheet, "RGBA")
    buffer = io.BytesIO()
    if group.extension == "webp":
        image.save(buffer, "WEBP", quality=WEBP_QUALITY, method=WEBP_METHOD)
    else:
        image.save(buffer, "PNG")
    return buffer.getvalue()


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def ensure_originals(group: Group, force_refresh: bool = False) -> None:
    """首次运行时把改前公共文件备份到 assets-src（之后永不覆盖）。"""
    for direction in DIRS:
        orig = group.original_path(direction)
        if orig.exists() and not force_refresh:
            continue
        current = group.walk_path(direction)
        if not current.exists():
            raise FileNotFoundError(f"缺少素材：{current}")
        orig.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(current, orig)
        print(f"[originals] 备份 {current.relative_to(ROOT)} → {orig.relative_to(ROOT)}")


def write_manifest() -> None:
    data = {
        "tool": "tools/calibrate-zhou-walk-skin.py",
        "version": 2,
        "mail": 290,
        "note": "originals 为首次调色前的公共文件原样备份；--apply 永远从 originals 生成，幂等。version 2：皮肤 + 整体服饰/头发/描边配色；区域 skin/hair/shirt/trim/pants/shoes 为硬护栏，shoeAccent 仅诊断。",
        "webp": {"quality": WEBP_QUALITY, "method": WEBP_METHOD},
        "tolerance": {
            "meanRgb": MEAN_TOL,
            "frameRgb": FRAME_TOL,
            "clothMeanRgb": CLOTH_MEAN_TOL,
            "clothFrameRgb": CLOTH_FRAME_TOL,
        },
        "regions": list(REGION_NAMES),
        "requiredRegions": list(REQUIRED_REGIONS),
        "originals": {},
        "outputs": {},
    }
    for group in GROUPS:
        for direction in DIRS:
            orig = group.original_path(direction)
            out = group.walk_path(direction)
            if orig.exists():
                data["originals"][str(orig.relative_to(ORIGINALS))] = {
                    "sha256": sha256_file(orig),
                    "bytes": orig.stat().st_size,
                }
            if out.exists():
                data["outputs"][str(out.relative_to(ROOT / "public"))] = {
                    "sha256": sha256_file(out),
                    "bytes": out.stat().st_size,
                }
    MANIFEST.parent.mkdir(parents=True, exist_ok=True)
    MANIFEST.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


# ---------------------------------------------------------------- 测量
def frame_metrics(frame: np.ndarray, static_rgb_mean: np.ndarray) -> dict:
    mask = skin_mask(frame)
    n = int(mask.sum())
    if n == 0:
        return {"skinPixels": 0, "skinRgb": None, "delta": None}
    mean = frame[..., :3][mask].mean(0).astype(np.float64)
    delta = mean - static_rgb_mean
    return {
        "skinPixels": n,
        "skinRgb": [round(float(v), 2) for v in mean],
        "delta": [round(float(v), 2) for v in delta],
    }


def spill_count(frame: np.ndarray) -> int:
    m = skin_mask(frame)
    return int(spill_mask(frame, m).sum())


def _round_triplet(v):
    if v is None:
        return None
    return [round(float(x), 2) for x in v]


def _region_rows(frame: np.ndarray, masks: dict[str, np.ndarray], refs: dict) -> dict[str, dict]:
    return region_metrics(frame, masks, refs)


def _summarize_region(name: str, after_rows: list[dict], before_rows: list[dict] | None, refs: dict) -> dict:
    """把逐帧区域测量收敛成整组 meanΔ / max|Δ| + 是否达标。"""
    required = name in REQUIRED_REGIONS
    base = refs["regions"][name]
    a = [row[name] for row in after_rows]
    valid = [row["delta"] for row in a if row["delta"] is not None]
    mean_delta = (np.mean(np.asarray(valid, dtype=np.float64), axis=0) if valid else None)
    max_abs = (float(np.abs(np.asarray(valid, dtype=np.float64)).max()) if valid else None)
    reasons: list[str] = []
    if required:
        if base["rgb_mean"] is None or base["pixels"] < 20:
            reasons.append(f"static {name} region too small ({base['pixels']})")
        if any(row["pixels"] == 0 for row in a):
            reasons.append(f"{name} has empty frames")
        if mean_delta is None or max_abs is None:
            reasons.append(f"{name} has no pixels to measure")
        else:
            tol_mean, tol_frame = REGION_TOLERANCE[name]
            if float(np.abs(mean_delta).max()) > tol_mean:
                reasons.append(f"{name} mean delta {float(np.abs(mean_delta).max()):.2f} > {tol_mean}")
            if max_abs > tol_frame:
                reasons.append(f"{name} frame delta {max_abs:.2f} > {tol_frame}")
    before = None
    if before_rows is not None:
        b = [row[name] for row in before_rows]
        bvalid = [row["delta"] for row in b if row["delta"] is not None]
        bmean = (np.mean(np.asarray(bvalid, dtype=np.float64), axis=0) if bvalid else None)
        bmax = (float(np.abs(np.asarray(bvalid, dtype=np.float64)).max()) if bvalid else None)
        before = {
            "frames": b,
            "meanDelta": _round_triplet(bmean),
            "maxAbsDelta": None if bmax is None else round(bmax, 2),
        }
    return {
        "required": required,
        "static": {"pixels": base["pixels"], "rgb": _round_triplet(base["rgb_mean"])},
        "after": {
            "frames": a,
            "meanDelta": _round_triplet(mean_delta),
            "maxAbsDelta": None if max_abs is None else round(max_abs, 2),
            "ok": len(reasons) == 0,
            "reasons": reasons,
        },
        "before": before,
    }


def measure_direction(group: Group, direction: str) -> dict:
    static_path = group.static_path(direction)
    static = load_rgba(static_path)
    if static.shape[:2] != (group.static_size[1], group.static_size[0]):
        raise ValueError(f"站立图尺寸 {static.shape[:2]} != {group.static_size}（{static_path}）")
    refs, static_cells = prep_outfit_references(static)

    out_path = group.walk_path(direction)
    out_img = Image.open(out_path)
    format_name = (out_img.format or "").upper()
    out_mode = out_img.mode
    width, height = out_img.size
    sheet = np.asarray(out_img.convert("RGBA"), dtype=np.uint8)
    frames = split_frames(sheet, group)

    orig_path = group.original_path(direction)
    orig_img = Image.open(orig_path) if orig_path.exists() else None
    orig_sheet = np.asarray(orig_img.convert("RGBA"), dtype=np.uint8) if orig_img is not None else None
    orig_frames = split_frames(orig_sheet, group) if orig_sheet is not None else None

    # 固定区域掩码：以原件的结构和整体粗对齐推出来，改前/改后共用同一批像素，
    # 避免成品颜色改变后 color threshold 重新分类造成“假偏差”。
    after_rows: list[dict] = []
    before_rows: list[dict] = []
    for i, frame in enumerate(frames):
        if orig_frames is not None:
            masks = outfit_masks_for_original(orig_frames[i], refs)
            before_rows.append(_region_rows(orig_frames[i], masks, refs))
        else:
            lab = rgb2lab(frame[..., :3].astype(np.float32))
            masks = region_masks_from_lab(lab, cell_masks_from_lab(lab, frame))
        after_rows.append(_region_rows(frame, masks, refs))

    regions = {
        name: _summarize_region(name, after_rows, before_rows if orig_frames is not None else None, refs)
        for name in REGION_NAMES
    }

    # 兼容旧 JSON：顶层保留 skin 的 frames/meanDelta/maxAbsDelta（新代码请读 regions）。
    skin_after = regions["skin"]["after"]
    skin_before = regions["skin"]["before"]
    skin_frames = [
        {
            "frame": i,
            "skinPixels": row["skin"]["pixels"],
            "skinRgb": row["skin"]["rgb"],
            "delta": row["skin"]["delta"],
        }
        for i, row in enumerate(after_rows)
    ]
    frame_rows = skin_frames

    entry: dict = {
        "static": {
            "path": str(static_path.relative_to(ROOT)),
            "size": [int(static.shape[1]), int(static.shape[0])],
            "skinPixels": refs["skin"]["pixel_count"],
            "skinRgb": _round_triplet(refs["skin"]["rgb_mean"]),
            "regions": {
                name: {
                    "pixels": refs["regions"][name]["pixels"],
                    "rgb": _round_triplet(refs["regions"][name]["rgb_mean"]),
                }
                for name in REGION_NAMES
            },
        },
        "file": {
            "path": str(out_path.relative_to(ROOT)),
            "format": format_name,
            "mode": out_mode,
            "width": int(width),
            "height": int(height),
            "frames": len(frames),
            "bytes": int(out_path.stat().st_size),
            "expectedFormat": group.expected_format,
            "expectedWidth": group.frame_width * group.frame_count,
            "expectedHeight": FRAME_H,
            "frameWidth": group.frame_width,
        },
        "frames": frame_rows,
        "regions": regions,
        "meanDelta": skin_after["meanDelta"],
        "maxAbsDelta": skin_after["maxAbsDelta"],
        "spillYellow": {
            "after": [spill_count(frame) for frame in frames],
        },
    }

    if orig_frames is not None:
        bframes = [
            {
                "frame": i,
                "skinPixels": row["skin"]["pixels"],
                "skinRgb": row["skin"]["rgb"],
                "delta": row["skin"]["delta"],
            }
            for i, row in enumerate(before_rows)
        ]
        entry["before"] = {
            "file": {
                "format": (orig_img.format or "").upper(),
                "width": int(orig_img.size[0]),
                "height": int(orig_img.size[1]),
                "bytes": int(orig_path.stat().st_size),
            },
            "frames": bframes,
            "meanDelta": skin_before["meanDelta"],
            "maxAbsDelta": skin_before["maxAbsDelta"],
            "spillYellow": [spill_count(frame) for frame in orig_frames],
            "regions": {name: regions[name]["before"] for name in REGION_NAMES},
        }
        entry["alphaMaxDelta"] = int(
            np.abs(sheet[..., 3].astype(np.int16) - orig_sheet[..., 3].astype(np.int16)).max()
        )
        entry["shapePreserved"] = bool(sheet.shape == orig_sheet.shape)
    else:
        entry["before"] = None
        entry["alphaMaxDelta"] = None
        entry["shapePreserved"] = None

    # 结构 / 容差判定
    reasons: list[str] = []
    if format_name != group.expected_format:
        reasons.append(f"format {format_name} != {group.expected_format}")
    if out_mode != "RGBA":
        reasons.append(f"mode {out_mode} != RGBA")
    if (width, height) != (group.frame_width * group.frame_count, FRAME_H):
        reasons.append(f"size {width}x{height} != {group.frame_width * group.frame_count}x{FRAME_H}")
    if len(frames) != group.frame_count:
        reasons.append("frame count changed")
    if entry["alphaMaxDelta"] not in (None, 0):
        reasons.append(f"alpha changed (max {entry['alphaMaxDelta']})")
    if entry["shapePreserved"] is False:
        reasons.append("sheet shape changed")
    if any(r["skinPixels"] < 400 for r in frame_rows):
        reasons.append("skin pixel count too low")
    for name in REQUIRED_REGIONS:
        for reason in regions[name]["after"]["reasons"]:
            reasons.append(reason)
    entry["ok"] = len(reasons) == 0
    entry["reasons"] = reasons
    return entry


def measure(only: str | None = None) -> dict:
    result = {
        "tool": "calibrate-zhou-walk-outfit",
        "tolerance": {
            "meanRgb": MEAN_TOL,
            "frameRgb": FRAME_TOL,
            "clothMeanRgb": CLOTH_MEAN_TOL,
            "clothFrameRgb": CLOTH_FRAME_TOL,
        },
        "regions": list(REGION_NAMES),
        "requiredRegions": list(REQUIRED_REGIONS),
        "groups": {},
    }
    ok = True
    for group in GROUPS:
        if only and group.name != only:
            continue
        entries = {}
        for direction in DIRS:
            entries[direction] = measure_direction(group, direction)
            ok = ok and entries[direction]["ok"]
        result["groups"][group.name] = {
            "frameWidth": group.frame_width,
            "frameHeight": FRAME_H,
            "frames": group.frame_count,
            "dirs": entries,
        }
    result["ok"] = ok
    return result


# ---------------------------------------------------------------- 主流程
def apply(only: str | None = None) -> int:
    for group in GROUPS:
        if only and group.name != only:
            continue
        ensure_originals(group)
        for direction in DIRS:
            static = load_rgba(group.static_path(direction))
            if static.shape[:2] != (group.static_size[1], group.static_size[0]):
                raise ValueError(f"站立图尺寸异常：{group.static_path(direction)}")
            refs, _static_cells = prep_outfit_references(static)
            orig_path = group.original_path(direction)
            sheet = np.asarray(Image.open(orig_path).convert("RGBA"), dtype=np.uint8)
            frames = split_frames(sheet, group)
            calibrated: list[np.ndarray] = []
            contexts: list[dict] = []
            for frame in frames:
                res, ctx = calibrate_outfit_frame(frame, refs)
                calibrated.append(res)
                contexts.append(ctx)
            correction = 0.0

            # 编码回读闭环：WebP q92 的 4:2:0 色度下采样会把皮肤 / 白衬衫 / 深蓝裤子 /
            # 白鞋 / 头发 / 蓝领条的区域均值再拉偏 ~1–4；这里按「解码后的成品」逐帧量
            # 每个必需区域的 RGB 残差，在编码前只对这些固定区域像素做小幅均匀补偿；
            # alpha 与所有其他像素保持不变。PNG（潜行）是无损的，残差本就 <1，仍同一循环。
            region_means = {name: refs["regions"][name]["rgb_mean"] for name in REQUIRED_REGIONS}
            for _attempt in range(6):
                out_sheet = np.concatenate(calibrated, axis=1)
                payload = encode_sheet(group, out_sheet)
                decoded = np.asarray(Image.open(io.BytesIO(payload)).convert("RGBA"), dtype=np.uint8)
                decoded_frames = split_frames(decoded, group)
                all_deltas: list[dict[str, np.ndarray]] = []
                worst = 0.0
                for frame, ctx in zip(decoded_frames, contexts):
                    frame_deltas: dict[str, np.ndarray] = {}
                    for name in REQUIRED_REGIONS:
                        mask = ctx["region_masks"][name]
                        target = region_means[name]
                        if target is None or int(mask.sum()) < 12:
                            continue
                        delta = frame[..., :3][mask].mean(0).astype(np.float64) - target
                        frame_deltas[name] = delta
                        worst = max(worst, float(np.abs(delta).max()))
                    all_deltas.append(frame_deltas)
                if worst <= 0.6:
                    break
                correction += float(worst)
                adjusted = []
                for frame, ctx, frame_deltas in zip(calibrated, contexts, all_deltas):
                    uint = frame.astype(np.int16).copy()
                    for name, delta in frame_deltas.items():
                        mask = ctx["region_masks"][name]
                        for ch in range(3):
                            # 每区域/每帧独立：只补偿仍偏离 >0.3 的通道，避免在 0 附近过调
                            step = -delta[ch] if abs(delta[ch]) > 0.3 else 0.0
                            if step != 0.0:
                                uint[..., ch][mask] = np.clip(
                                    uint[..., ch][mask].astype(np.float64) + step, 0, 255
                                ).round().astype(np.int16)
                    adjusted.append(uint.astype(np.uint8))
                calibrated = adjusted
            else:
                # 补偿次数用尽：对最后一次调整后的帧重新编码，保证成品与 out_sheet 一致
                out_sheet = np.concatenate(calibrated, axis=1)
                payload = encode_sheet(group, out_sheet)
            out_sheet = np.concatenate(calibrated, axis=1)
            target = group.walk_path(direction)
            target.write_bytes(payload)
            print(
                f"[apply] {group.name:6s} {direction:10s} → {target.relative_to(ROOT)} "
                f"({out_sheet.shape[1]}x{out_sheet.shape[0]}, {target.stat().st_size} B, "
                f"codec region compensation |Δrgb| sum {correction:.2f})"
            )
    write_manifest()
    report = measure(only)
    if not report["ok"]:
        for gname, g in report["groups"].items():
            for dname, e in g["dirs"].items():
                if not e["ok"]:
                    print(f"[warn] {gname}/{dname}: {', '.join(e['reasons'])}", file=sys.stderr)
        return 1
    return 0


def print_human(report: dict) -> None:
    print(
        f"tolerance: skin meanΔ ≤ {MEAN_TOL} / frame ≤ {FRAME_TOL}; "
        f"cloth/hair meanΔ ≤ {CLOTH_MEAN_TOL} / frame ≤ {CLOTH_FRAME_TOL}  |  overall ok={report['ok']}  "
        f"required regions={','.join(REQUIRED_REGIONS)} (shoeAccent diagnostic only)"
    )
    for gname, g in report["groups"].items():
        print(f"\n== {gname}: frame {g['frameWidth']}x{g['frameHeight']} × {g['frames']} ==")
        for dname, e in g["dirs"].items():
            f = e["file"]
            print(
                f"{dname:10s} {f['format']:4s} {f['width']}x{f['height']} {f['bytes']:>7d}B "
                f"alphaΔ={e['alphaMaxDelta']} spill before={sum(e['before']['spillYellow']) if e.get('before') else '-'} "
                f"after={sum(e['spillYellow']['after'])}"
            )
            for rname in REGION_NAMES:
                r = e["regions"][rname]
                a = r["after"]
                b = r["before"]
                print(
                    f"  {rname:10s} meanΔ={str(a['meanDelta']):26s} max|Δ|={str(a['maxAbsDelta']):6s} "
                    f"before max|Δ|={str(b['maxAbsDelta']) if b else '-'}"
                    f"{'' if r['required'] else '  [diagnostic]'}"
                )
            if not e["ok"]:
                print(f"{'':10s} FAIL: {', '.join(e['reasons'])}")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Q 版主角行走帧整体配色校准（邮件 uid=290，追加服饰）")
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--apply", action="store_true", help="从 originals 重新生成成品（幂等）")
    group.add_argument("--check", action="store_true", help="只量不改：每朝向每帧皮肤/服饰分区域统计 + 格式/尺寸/容差")
    parser.add_argument("--json", action="store_true", help="(--check) 输出 JSON，供测试读取")
    parser.add_argument("--only", choices=["walk", "crouch"], help="只处理 walk（普通）或 crouch（潜行）")
    args = parser.parse_args(argv)

    if args.apply:
        code = apply(args.only)
        if args.json:
            report = measure(args.only)
            print(json.dumps(report, ensure_ascii=False))
        return code

    report = measure(args.only)
    if args.json:
        print(json.dumps(report, ensure_ascii=False))
    else:
        print_human(report)
    return 0 if report["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
