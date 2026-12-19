#!/usr/bin/env python3
"""把仓库内 2×2 宝箱源图合成为两关共用的像素画宝箱资产（本地、免费、可复跑）。

源图（唯一真值，已入库）：`assets-src/ui/ch01/chest/chest_4grid.webp`
——实际编码为 WebP（RGBA 2048×2048，无损转码自获批的游戏素材大师 job
imxub4pz70d70b7 / doubao-seedream-5-5-261028 原图；与 job 原图逐像素一致）。
脚本**不访问网络、不调用生成、不读取用户主目录或 `.evidence` 里的源图**；
`.evidence/cining-polish/chest/` 只作为本地输出（manifest / contact sheet）目录。

必要依赖与许可（Python 3）：
- Pillow（HPND License）——图像读写、裁切、合成、WebP contact sheet；
- NumPy（BSD-3-Clause）——数组与 alpha/像素运算；
- opencv-python-headless（Apache-2.0；本机 4.13.x）——SIFT 对齐、RANSAC 仿射、
  Farneback 光流、连通域/膨胀、remap/k-means。**OpenCV 是本脚本新引入的依赖**
  （此前仓库 Python 工具只用 Pillow/NumPy）；未使用 contrib 模块，headless 版无 GUI 依赖。
安装：`python3 -m pip install pillow numpy opencv-python-headless`

流程（全部本地 Pillow / OpenCV / NumPy，免费可复跑）：
1. 四等分；左上（闭）与左下（中段）水平镜像，统一为「前脸锁扣朝左下、右侧提手朝右下」；
2. 每个象限只保留最大 alpha 连通域（阈值 8 + 2px 膨胀），**清掉右下格贴边杂点**；
3. SIFT 低半身特征 → estimateAffinePartial2D 对齐到右下全开帧，再按脚底锚点平移；
4. 在四枚对齐关键帧（闭 / 微开 / 半开 / 全开）之间用 Farneback 光流做单侧形变，
   生成 11 帧连续开盖（0..10；半开处换面时用单侧形变避免重影）；
5. 每帧把 y>=590 的箱身区域锁死为全开帧箱身（同一箱身铰链投影，箱体不动）；
6. 预乘 alpha 面积降采样到 56×56 美术像素 → 硬 alpha → k-means 44 色 → 2× 最近邻放大为
   112×112 RGBA（游戏内 1:1 显示，2 设计 px = 1 美术像素）；
7. 导出：闭/开静态图（旧 kitchen 路径，同时充当第 0/10 帧，不重复存）、
   中间 9 帧单张 sheet `chest_open_sheet.png`（9×112×112，运行时注册 f01..f09）、
   内胆暖金发光遮罩、柔光、收纳徽记与证据 contact sheet / manifest。

用法：
    python3 tools/compose-chest-assets.py
    python3 tools/compose-chest-assets.py --source <源图> --out-root <仓库根>
"""
from __future__ import annotations

import argparse
import hashlib
import importlib.metadata as metadata
import json
import platform
import shutil
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, __version__ as PIL_VERSION

HERE = Path(__file__).resolve().parent
REPO = HERE.parent
EVIDENCE = REPO / ".evidence" / "cining-polish" / "chest"
SOURCE_REL = "assets-src/ui/ch01/chest/chest_4grid.webp"
DEFAULT_SOURCE = REPO / SOURCE_REL
WORK = EVIDENCE / "work"

QUAD = 1024
NAMES = ("tl_closed", "tr_ajar", "bl_mid", "br_open")
MIRROR = {"tl_closed", "bl_mid"}

# 与四枚关键帧一一对应的 11 帧计划： (段起关键帧, 段内进度)
FRAME_PLAN = (
    (0, 0.0),
    (0, 0.33),
    (0, 0.67),
    (1, 0.0),
    (1, 0.33),
    (1, 0.67),
    (2, 0.0),
    (2, 0.25),
    (2, 0.5),
    (2, 0.75),
    (3, 0.0),
)

# 对齐后 1024 画布上的统一裁切（含四帧并集外接框 + 透明留边），928×928。
CROP = (63, 31, 991, 959)
ART_PX = 56
DISPLAY_SCALE = 2
PALETTE_COLORS = 44
ALPHA_CUT = 96
BODY_LOCK_Y = 590

# 输出（相对仓库根）
STATIC_CLOSED = "public/assets/img/ui/ch01/kitchen/chest_closed.png"
STATIC_OPEN = "public/assets/img/ui/ch01/kitchen/chest_open.png"
FRAME_DIR = "public/assets/img/ui/ch01/chest"

# 锚点：以最终 56×56 美术画布为坐标系（显示时 ×2）。
EMIT_ART = (28.0, 32.0)     # 全开帧内胆中心（奖励图标弹出起点；×2 后相对底部原点 dx=0, dy=-48）
BADGE_ART_CENTER = (24.0, 24.0)


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def load_quadrants(source: Path) -> dict[str, np.ndarray]:
    im = Image.open(source).convert("RGBA")
    if im.size != (2048, 2048):
        raise SystemExit(f"源图应为 2048×2048，实际 {im.size}")
    out: dict[str, np.ndarray] = {}
    for index, name in enumerate(NAMES):
        x0 = (index % 2) * QUAD
        y0 = (index // 2) * QUAD
        q = im.crop((x0, y0, x0 + QUAD, y0 + QUAD))
        if name in MIRROR:
            q = q.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        out[name] = np.array(q)
    return out


def clean_largest_component(arr: np.ndarray) -> np.ndarray:
    """只保留最大 alpha 连通域（含 2px 抗锯齿边），清掉贴边/漂浮杂点。"""
    out = arr.copy()
    alpha = out[..., 3]
    mask = (alpha > 8).astype(np.uint8)
    n, labels, stats, _ = cv2.connectedComponentsWithStats(mask, 8)
    if n <= 1:
        return out
    best = 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))
    main = (labels == best).astype(np.uint8)
    dilated = cv2.dilate(main, np.ones((5, 5), np.uint8), iterations=1)
    keep = (main > 0) | ((dilated > 0) & (alpha > 0))
    out[..., 3] = np.where(keep, alpha, 0)
    out_alpha = out[..., 3:4].astype(np.float64)
    out[..., :3] = np.where(out_alpha > 0, out[..., :3], 0).astype(np.uint8)
    return out


def foot_anchor(arr: np.ndarray) -> tuple[float, int]:
    """底部 20 行前景的列中心 + 最底前景行；用于把四帧的脚底/箱身落点对齐。"""
    alpha = arr[..., 3]
    ys, xs = np.where(alpha > 128)
    if len(ys) == 0:
        raise SystemExit("空 foreground")
    bottom = int(ys.max())
    low = np.where((alpha[bottom - 20 : bottom + 1] > 128).any(axis=0))[0]
    center = (float(low.min()) + float(low.max())) / 2.0
    return center, bottom


def align_keyframes(quads: dict[str, np.ndarray]) -> tuple[list[np.ndarray], list[dict]]:
    """SIFT 局部仿射 + 脚底锚点平移，把四枚关键帧对齐到右下全开帧。"""
    cv2.setRNGSeed(20261219)
    ref = quads["br_open"]
    rg = cv2.cvtColor(ref[..., :3], cv2.COLOR_RGB2GRAY)
    rmask = ((ref[..., 3] > 180).astype(np.uint8)) * 255
    rmask[:560, :] = 0
    sift = cv2.SIFT_create(nfeatures=4000, contrastThreshold=0.015)
    kp_r, des_r = sift.detectAndCompute(rg, rmask)
    bf = cv2.BFMatcher(cv2.NORM_L2)
    affine_by_name: dict[str, np.ndarray] = {}
    aligned: dict[str, np.ndarray] = {"br_open": ref.copy()}
    for name in NAMES:
        if name == "br_open":
            continue
        img = quads[name]
        gray = cv2.cvtColor(img[..., :3], cv2.COLOR_RGB2GRAY)
        mask = ((img[..., 3] > 180).astype(np.uint8)) * 255
        mask[: int(QUAD * 0.45), :] = 0
        kp, des = sift.detectAndCompute(gray, mask)
        if des is None or len(kp) < 8:
            raise SystemExit(f"{name}: 特征不足，无法对齐")
        matches = bf.knnMatch(des, des_r, k=2)
        good = [a for a, b in matches if a.distance < 0.75 * b.distance]
        src = np.float32([kp[m.queryIdx].pt for m in good]).reshape(-1, 1, 2)
        dst = np.float32([kp_r[m.trainIdx].pt for m in good]).reshape(-1, 1, 2)
        m, inliers = cv2.estimateAffinePartial2D(
            src, dst, method=cv2.RANSAC, ransacReprojThreshold=6, maxIters=5000
        )
        if m is None or inliers is None or int(inliers.sum()) < 8:
            raise SystemExit(f"{name}: 仿射对齐失败")
        affine_by_name[name] = m
        aligned[name] = cv2.warpAffine(
            img, m, (QUAD, QUAD), flags=cv2.INTER_CUBIC, borderValue=(0, 0, 0, 0)
        )
    # 统一脚底：底部 20 行前景列中心与最底行都对齐到全开帧。
    ref_cx, ref_bottom = foot_anchor(aligned["br_open"])
    anchors: dict[str, dict] = {}
    for name in NAMES:
        if name == "br_open":
            anchors[name] = {"translation": [0, 0], "footCenter": ref_cx, "bottom": ref_bottom}
            continue
        cx, bottom = foot_anchor(aligned[name])
        dx = int(round(ref_cx - cx))
        dy = int(round(ref_bottom - bottom))
        mt = np.float32([[1, 0, dx], [0, 1, dy]])
        aligned[name] = cv2.warpAffine(
            aligned[name], mt, (QUAD, QUAD), flags=cv2.INTER_LINEAR, borderValue=(0, 0, 0, 0)
        )
        anchors[name] = {
            "translation": [dx, dy],
            "footCenter": cx,
            "bottom": bottom,
        }
    meta = {
        "siftAffine": {k: np.round(v, 4).tolist() for k, v in affine_by_name.items()},
        "footAnchors": anchors,
        "targetFoot": {"centerX": ref_cx, "bottom": ref_bottom},
    }
    return [aligned[n] for n in NAMES], meta


def comp_gray(arr: np.ndarray) -> np.ndarray:
    a = arr.astype(np.float32)
    al = a[..., 3:4] / 255.0
    rgb = a[..., :3] * al + 100 * (1 - al)
    return cv2.cvtColor(rgb.astype(np.uint8), cv2.COLOR_RGB2GRAY)


def flow_pair(a: np.ndarray, b: np.ndarray) -> np.ndarray:
    ga = comp_gray(a)
    gb = comp_gray(b)
    sa = cv2.resize(ga, (512, 512), interpolation=cv2.INTER_AREA)
    sb = cv2.resize(gb, (512, 512), interpolation=cv2.INTER_AREA)
    f = cv2.calcOpticalFlowFarneback(sa, sb, None, 0.5, 4, 31, 3, 7, 1.5, 0)
    return cv2.resize(f, (QUAD, QUAD), interpolation=cv2.INTER_LINEAR) * 2.0


def warp_rgba(arr: np.ndarray, flow: np.ndarray, scale: float) -> np.ndarray:
    a = arr.astype(np.float32)
    a[..., :3] *= a[..., 3:4] / 255.0
    gx, gy = np.meshgrid(
        np.arange(QUAD, dtype=np.float32), np.arange(QUAD, dtype=np.float32)
    )
    out = cv2.remap(
        a,
        gx + scale * flow[..., 0],
        gy + scale * flow[..., 1],
        cv2.INTER_LINEAR,
        borderMode=cv2.BORDER_CONSTANT,
        borderValue=(0, 0, 0, 0),
    )
    al = out[..., 3:4]
    rgb = np.where(
        al > 1e-3, out[..., :3] / np.maximum(al / 255.0, 1e-6), out[..., :3]
    )
    return np.concatenate(
        [np.clip(rgb, 0, 255), np.clip(al, 0, 255)], axis=-1
    ).astype(np.float32)


def build_raw_frames(keys: list[np.ndarray]) -> list[np.ndarray]:
    """四枚关键帧 → 11 帧连续开盖（单侧光流形变 + 锁死箱身）。"""
    key_arrays = [k.copy() for k in keys]
    fwd = [flow_pair(key_arrays[i], key_arrays[i + 1]) for i in range(3)]
    bwd = [flow_pair(key_arrays[i + 1], key_arrays[i]) for i in range(3)]
    base = key_arrays[3].astype(np.float32)

    def morph(seg: int, t: float) -> np.ndarray:
        if t <= 0:
            return key_arrays[seg].astype(np.float32)
        if t >= 1:
            return key_arrays[seg + 1].astype(np.float32)
        if t <= 0.5:
            # 从 A 侧单侧向前形变；不混合两幅错位的图，避免重影。
            return warp_rgba(key_arrays[seg], fwd[seg], t)
        return warp_rgba(key_arrays[seg + 1], bwd[seg], 1 - t)

    frames: list[np.ndarray] = []
    for index, (seg, t) in enumerate(FRAME_PLAN):
        arr = morph(seg, t)
        # 同一箱身：y>=590 的箱体（前面板、侧面、包角、矮脚）锁死为全开帧。
        arr[BODY_LOCK_Y:, :, :] = base[BODY_LOCK_Y:, :, :]
        frames.append(np.clip(arr, 0, 255).astype(np.uint8))
        if index in (0, 3, 6, 10):
            Image.fromarray(frames[-1]).save(WORK / f"key_{index:02d}.png")
    return frames


def pixelize(src_rgba: np.ndarray) -> np.ndarray:
    """1024 对齐帧 → 56×56 硬边像素画（RGBA uint8，透明外 RGB=0）。"""
    x0, y0, x1, y1 = CROP
    im = src_rgba[y0:y1, x0:x1]
    a = im.astype(np.float32)
    a[..., :3] *= a[..., 3:4] / 255.0
    small = cv2.resize(a, (ART_PX, ART_PX), interpolation=cv2.INTER_AREA)
    al = small[..., 3]
    rgb = np.where(
        al[..., None] > 1e-3,
        small[..., :3] / np.maximum(al[..., None] / 255.0, 1e-6),
        0,
    )
    rgb = np.clip(rgb, 0, 255)
    mask = al >= ALPHA_CUT
    pts = rgb[mask].astype(np.float32)
    if len(pts) == 0:
        raise SystemExit("降采样后无前景像素")
    cv2.setRNGSeed(20261219)
    criteria = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 20, 1.0)
    k = min(PALETTE_COLORS, len(pts))
    _, labels, centers = cv2.kmeans(pts, k, None, criteria, 3, cv2.KMEANS_PP_CENTERS)
    quant = np.zeros_like(rgb)
    centers = np.clip(centers, 0, 255)
    quant[mask] = centers[labels.ravel()]
    out = np.zeros((ART_PX, ART_PX, 4), np.uint8)
    out[..., :3] = np.round(quant).astype(np.uint8)
    out[..., 3] = mask.astype(np.uint8) * 255
    return out


def upscale2(arr: np.ndarray) -> np.ndarray:
    return np.repeat(np.repeat(arr, DISPLAY_SCALE, axis=0), DISPLAY_SCALE, axis=1)


def save_png(arr: np.ndarray, path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(arr, "RGBA").save(path, optimize=True)


def build_liner_glow(open_frame: np.ndarray) -> np.ndarray:
    """全开帧内胆范围（暖金、柔边遮罩）→ 56×56 → 2×。运行时 ADD 叠在箱内。"""
    alpha = open_frame[..., 3].astype(np.float32) / 255.0
    mask = np.zeros((QUAD, QUAD), np.float32)
    poly = np.array(
        [[160, 492], [362, 412], [742, 546], [490, 644]], dtype=np.int32
    )
    fill = np.zeros((QUAD, QUAD), np.uint8)
    cv2.fillPoly(fill, [poly.reshape(-1, 1, 2)], 255)
    fill = cv2.GaussianBlur(fill, (0, 0), 22).astype(np.float32) / 255.0
    mask = fill * alpha

    # premultiplied 面积降采样到 56×56，再阈值柔化。
    small = cv2.resize(mask, (ART_PX, ART_PX), interpolation=cv2.INTER_AREA)
    gray = np.clip(small, 0.0, 1.0)
    # 统一颜色 #ffd284，alpha 通道承载遮罩（最大约 0.86）。
    art = np.zeros((ART_PX, ART_PX, 4), np.uint8)
    art[..., 0] = 255
    art[..., 1] = 210
    art[..., 2] = 132
    art[..., 3] = np.round(np.clip(gray * 0.90, 0, 1) * 255).astype(np.uint8)
    return upscale2(art)


def build_soft_glow(size: int = 128) -> np.ndarray:
    """箱体背后的柔和暖金光晕（UI 光效层可用柔边渐变；非像素 sprite）。"""
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
    c = (size - 1) / 2.0
    r = np.sqrt((xx - c) ** 2 + (yy - c) ** 2) / (size * 0.5)
    t = np.clip(1.0 - r, 0.0, 1.0)
    a = np.power(t, 1.9) * 0.82
    out = np.zeros((size, size, 4), np.uint8)
    out[..., 0] = 255
    out[..., 1] = 214
    out[..., 2] = 140
    out[..., 3] = np.round(a * 255).astype(np.uint8)
    return out


def build_badge() -> np.ndarray:
    """48×48 像素收纳徽记（暗底金环 + 棕金挎包 + 星光），最近邻 2× → 96×96。"""
    S = 48
    im = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    # 外金环 + 墨底
    d.ellipse((1, 1, S - 2, S - 2), fill=(216, 183, 106, 255))
    d.ellipse((4, 4, S - 5, S - 5), fill=(10, 15, 26, 250))
    d.ellipse((6, 6, S - 7, S - 7), outline=(140, 113, 58, 220), width=1)
    # 挎包提手
    d.arc((14, 10, 34, 30), start=185, end=355, fill=(216, 183, 106, 255), width=3)
    # 包身
    d.rounded_rectangle((10, 21, 38, 39), radius=5, fill=(112, 56, 36, 255), outline=(240, 215, 154, 255), width=1)
    # 包盖
    d.polygon([(10, 22), (38, 22), (35, 30), (24, 35), (13, 30)], fill=(176, 101, 58, 255))
    d.line([(11, 23), (37, 23)], fill=(240, 215, 154, 255), width=1)
    # 金扣
    d.rectangle((22, 29, 26, 33), fill=(240, 215, 154, 255))
    d.point((24, 31), fill=(90, 50, 25, 255))
    # 金色缝线与星光
    d.line([(12, 36), (36, 36)], fill=(216, 183, 106, 200), width=1)
    d.line([(38, 9), (38, 15)], fill=(255, 236, 170, 255), width=1)
    d.line([(35, 12), (41, 12)], fill=(255, 236, 170, 255), width=1)
    d.point((38, 12), fill=(255, 248, 210, 255))
    art = np.array(im)
    return np.repeat(np.repeat(art, 2, axis=0), 2, axis=1)


def write_contact_sheets(frames_art: list[np.ndarray]) -> None:
    # 11 帧在 2× 成品尺寸（112）下铺 4×3，灰底。
    cell = ART_PX * DISPLAY_SCALE
    gap = 12
    cols = 4
    rows = 3
    sheet = Image.new("RGBA", (cols * (cell + gap) + gap, rows * (cell + gap) + gap), (92, 92, 92, 255))
    for i, arr in enumerate(frames_art):
        im = Image.fromarray(upscale2(arr), "RGBA")
        x = gap + (i % cols) * (cell + gap)
        y = gap + (i // cols) * (cell + gap)
        sheet.alpha_composite(im, (x, y))
    sheet.convert("RGB").save(EVIDENCE / "contact-frames-112.png")

    # 关键 4 帧 + 透明底/浅底检查。
    key_idx = [0, 3, 6, 10]
    ksheet = Image.new("RGBA", (cols * (cell + gap) + gap, (cell + gap) + gap), (92, 92, 92, 255))
    for j, i in enumerate(key_idx):
        im = Image.fromarray(upscale2(frames_art[i]), "RGBA")
        ksheet.alpha_composite(im, (gap + j * (cell + gap), gap))
    ksheet.convert("RGB").save(EVIDENCE / "contact-keyframes-112.png")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=DEFAULT_SOURCE)
    parser.add_argument("--out-root", type=Path, default=REPO)
    args = parser.parse_args()
    out_root: Path = args.out_root
    source: Path = args.source
    if source.suffix.lower() != ".webp":
        raise SystemExit(f"源图文件扩展名必须为 .webp（实际编码 WebP）：{source}")
    with Image.open(source) as probe:
        source_format = probe.format
        source_size = probe.size
    if source_format != "WEBP":
        raise SystemExit(f"源图必须为实际 WebP 编码，当前为 {source_format}：{source}")
    WORK.mkdir(parents=True, exist_ok=True)
    EVIDENCE.mkdir(parents=True, exist_ok=True)

    quads = load_quadrants(source)
    cleaned = {name: clean_largest_component(arr) for name, arr in quads.items()}
    # 证据：清理后的四格（镜像统一后、对齐前）若有需要可查。
    keys, align_meta = align_keyframes(cleaned)
    raw_frames = build_raw_frames(keys)
    frames_art = [pixelize(raw) for raw in raw_frames]

    # 备份旧静态图（只在证据目录；重复运行不覆盖最初的旧图）。
    old_dir = EVIDENCE / "old"
    for static in (STATIC_CLOSED, STATIC_OPEN):
        src_path = out_root / static
        bak = old_dir / (src_path.stem + "_old.png")
        if src_path.exists() and not bak.exists():
            bak.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(src_path, bak)

    # 静态闭/开：沿用旧 kitchen 路径与 key。
    closed_2x = upscale2(frames_art[0])
    open_2x = upscale2(frames_art[10])
    save_png(closed_2x, out_root / STATIC_CLOSED)
    save_png(open_2x, out_root / STATIC_OPEN)

    # 中间帧 sheet（第 1..9 帧，9×112×112）+ 光效 + 收纳徽记。
    # 第 0/10 帧与闭/开静态图完全相同，直接复用 closed/open key，不另存重复文件。
    frame_dir = out_root / FRAME_DIR
    frame_dir.mkdir(parents=True, exist_ok=True)
    for legacy in frame_dir.glob("chest_open_[0-9][0-9].png"):
        legacy.unlink()
    cell = ART_PX * DISPLAY_SCALE
    sheet = np.zeros((cell, cell * (len(frames_art) - 2), 4), np.uint8)
    for i in range(1, len(frames_art) - 1):
        sheet[:, (i - 1) * cell : i * cell, :] = upscale2(frames_art[i])
    sheet_path = frame_dir / "chest_open_sheet.png"
    save_png(sheet, sheet_path)
    saved: list[dict] = []
    for i, arr in enumerate(frames_art):
        if i == 0:
            source_ref = STATIC_CLOSED
            frame_name = None
        elif i == len(frames_art) - 1:
            source_ref = STATIC_OPEN
            frame_name = None
        else:
            source_ref = str(sheet_path.relative_to(out_root))
            frame_name = f"f{i:02d}"
        saved.append(
            {
                "index": i,
                "source": source_ref,
                "sheetFrame": frame_name,
                "artBBox": list(Image.fromarray(arr, "RGBA").getbbox() or ()),
            }
        )
    liner = build_liner_glow(keys[3])
    save_png(liner, frame_dir / "chest_liner_glow.png")
    glow = build_soft_glow(128)
    save_png(glow, frame_dir / "chest_glow.png")
    badge = build_badge()
    save_png(badge, frame_dir / "chest_badge.png")
    save_png(liner, EVIDENCE / "chest_liner_glow_preview.png")
    save_png(badge, EVIDENCE / "chest_badge_preview.png")
    save_png(glow, EVIDENCE / "chest_glow_preview.png")
    write_contact_sheets(frames_art)

    # 额外对照：把 liner glow 叠到底帧上看范围是否只盖内胆（仅证据目录）。
    dbg = Image.new("RGBA", (112, 112), (50, 50, 50, 255))
    dbg.alpha_composite(Image.fromarray(open_2x, "RGBA"))
    dbg.alpha_composite(Image.fromarray(liner, "RGBA"))
    dbg.convert("RGB").resize((448, 448), Image.Resampling.NEAREST).save(
        EVIDENCE / "liner-glow-over-open.png"
    )

    def dependency_version(dist_name: str, fallback: str) -> str:
        try:
            return metadata.version(dist_name)
        except metadata.PackageNotFoundError:
            return fallback

    source_record = (
        str(source.resolve().relative_to(REPO))
        if source.resolve().is_relative_to(REPO)
        else str(source)
    )
    manifest = {
        "generatedBy": "tools/compose-chest-assets.py",
        "dependencies": {
            "python": platform.python_version(),
            "pillow": {"version": PIL_VERSION, "license": "HPND"},
            "numpy": {"version": np.__version__, "license": "BSD-3-Clause"},
            "opencv-python-headless": {
                "version": dependency_version("opencv-python-headless", cv2.__version__),
                "license": "Apache-2.0",
            },
        },
        "source": {
            "path": source_record,
            "format": source_format,
            "width": source_size[0],
            "height": source_size[1],
            "bytes": source.stat().st_size,
            "jobId": "imxub4pz70d70b7",
            "sha256": sha256_file(source),
            "note": "仓库内专用源图（实际 WebP 编码；由获批 job 原图无损转码，逐像素一致）；左上/左下镜像统一朝向后按最大 alpha 连通域清掉右下格贴边杂点",
        },
        "framePlan": [{"segment": s, "t": t} for s, t in FRAME_PLAN],
        "keyframes": {
            "0": "tl_closed（镜像）",
            "3": "tr_ajar",
            "6": "bl_mid（镜像）",
            "10": "br_open",
        },
        "alignment": align_meta,
        "bodyLock": {"rowFrom": BODY_LOCK_Y, "source": "br_open", "canvas": QUAD},
        "crop": list(CROP),
        "artPx": ART_PX,
        "display": {"scale": DISPLAY_SCALE, "width": ART_PX * DISPLAY_SCALE, "height": ART_PX * DISPLAY_SCALE},
        "paletteColors": PALETTE_COLORS,
        "alphaCut": ALPHA_CUT,
        "anchors": {
            "emitArt": list(EMIT_ART),
            "emitDesignPx": [EMIT_ART[0] * DISPLAY_SCALE, EMIT_ART[1] * DISPLAY_SCALE],
            "origin": "bottom-center (0.5, 1)",
            "note": "emitArt 相对 56×56 画布左上角；换算世界偏移：dx=(x-28)*2, dy=(y-56)*2",
        },
        "static": {
            "closed": {"file": STATIC_CLOSED, "bytes": (out_root / STATIC_CLOSED).stat().st_size},
            "open": {"file": STATIC_OPEN, "bytes": (out_root / STATIC_OPEN).stat().st_size},
        },
        "sheet": {
            "file": str(sheet_path.relative_to(out_root)),
            "bytes": sheet_path.stat().st_size,
            "sha256": sha256_file(sheet_path),
            "columns": len(frames_art) - 2,
            "cell": cell,
            "frames": [f"f{i:02d}" for i in range(1, len(frames_art) - 1)],
        },
        "frames": saved,
        "effects": {
            "linerGlow": str((frame_dir / "chest_liner_glow.png").relative_to(out_root)),
            "glow": str((frame_dir / "chest_glow.png").relative_to(out_root)),
            "badge": str((frame_dir / "chest_badge.png").relative_to(out_root)),
        },
    }
    (EVIDENCE / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2))
    print("wrote chest assets:")
    for item in saved:
        print(f"  frame {item['index']:02d} <- {item['source']}#{item['sheetFrame'] or 'base'}")
    print(f"  sheet {sheet_path.relative_to(out_root)} {sheet_path.stat().st_size}B")
    print("  static:", STATIC_CLOSED, STATIC_OPEN)
    print("  manifest:", EVIDENCE / "manifest.json")


if __name__ == "__main__":
    main()
