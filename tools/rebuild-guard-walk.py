#!/usr/bin/env python3
"""金吾卫（guard）四张侧向走帧的重建与比例验收（2026-12-19）。

## 背景（用户截图「右走变瘦」）

`public/assets/img/character/ch01/kitchen/guard/guard_walk_{right,left,down_right,down_left}.webp`
被旧 `normalize-walk-sheet.py` 按「行走帧 bbox 宽中位数 = 静态图 bbox 宽」做了非等比压扁：
侧向迈步时 bbox 被腿/甩臂/红缨撑宽（116.5 ≈ 静态 117），但刚性头肩带只剩 67 vs 静态 86（×0.779）、
头盔 75 vs 95（−21%）、躯干 80.5 vs 115（−30%）。运行时 `castScale()` 是纯等比（right 站/走同 scale
0.6384），没有渲染拉伸，所以必须修素材。旧 `load_frames()` 的 `scale=768:768` 还会把 3:4 视频横向
相对纵向拉宽 4/3（人物变胖），两件事叠加造成比例失真。

## 机制（零生成；检查端不读本机视频）

- 基准方向 `right` / `down_right` 从本地 raw 项目 `pmvx6m43lfd5e4a/videos/{right,downRight}.mp4`
  免费重抽 20 帧：保留宽高比解码（`scale=768:-2`）、绿度软键、步态周期搜索、只对选中 20 帧做 despill；
- **纵向**：按 20 帧内容高中位数等比缩到静态高 371，脚底 394，头心居中；
- **横向**：整向一个统一系数 `factor = 静态 body_width / 重抽帧 body_width 中位数`（`body_width` =
  内容上 5%–30% 行宽中位数，刚性头肩带，头肩一起缩放；不是 bbox 宽，不逐帧）；
  若理想系数让某帧内容贴到 192 帧边（留白 <1.5px），只允许**整向**向下微收（不是逐帧）；
- `left = right 逐帧镜像`、`down_left = down_right 逐帧镜像`（逐帧 `FLIP_LEFT_RIGHT`，不整张翻）；
- 比例/逐帧/脚底判定调用 `walk_sheet_common.ratio_violations()` —— 与 `repair-kitchen-walk-assets.py`
  检查端同一份阈值与逻辑；写盘前用 `measure_sheet()` 自检，不通过直接退出不落盘。

## 用法

    python3 tools/rebuild-guard-walk.py --check --json     # 只读验收（CI/pnpm test；不读本机视频、不需要 ffmpeg）
    python3 tools/rebuild-guard-walk.py --apply            # 维护者本机重建 4 张（需要 raw 视频 + ffmpeg）
    python3 tools/rebuild-guard-walk.py --self-test --json # 合成负例：压瘦/拉胖/单帧坏/脚底移位/镜像坏/旧 bbox 路径
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image

TOOLS_DIR = Path(__file__).resolve().parent
if str(TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DIR))

from walk_sheet_common import (  # noqa: E402
    FIGURE_BOTTOM,
    FRAME_H,
    PROPORTION_THRESHOLDS,
    bbox128,
    body_width,
    content_bbox,
    despill_edges,
    find_cycle,
    head_center_x,
    is_clipped,
    key_frame_raw,
    load_frames,
    mirror_sheet_frames,
    periodic_pose_picks,
    ratio_violations,
    sheet_ratio_metrics,
    thumb,
)

ROOT = TOOLS_DIR.parent
CAST_DIR = ROOT / "public/assets/img/character/ch01/kitchen/guard"
PROJECT = Path(
    os.environ.get(
        "GMM_GUARD_PROJECT",
        str(Path.home() / ".dsh/game-material-master/projects/pmvx6m43lfd5e4a"),
    )
)

FRAME_W = 192
FRAMES = 20
ALL_DIRS = ("down", "up", "left", "right", "down_left", "down_right", "up_left", "up_right")
BASES = (("right", "right"), ("down_right", "downRight"))
MIRROR_OF = {"left": "right", "down_left": "down_right"}
REBUILT = ("left", "right", "down_left", "down_right")
MIRROR_PAIRS = (("left", "right"), ("up_left", "up_right"), ("down_left", "down_right"))

#: 重建方向身高对齐静态（≤2%）；其余四向由运行时 walkHeightByDir 等比补偿，只 warn。
REBUILT_HEIGHT_DEV_MAX = 0.02
#: 逐帧镜像对：翻转后 alpha 平均绝对差（0–255）。
MIRROR_ALPHA_TOL = 4.0
#: 192 帧宽里至少给内容两侧留的余量（像素），用于整向系数的显式钳制。
FIT_MARGIN_TARGET = 1.5


def load_still_alpha(direction: str) -> np.ndarray:
    path = CAST_DIR / f"guard_{direction}.png"
    return np.asarray(Image.open(path).convert("RGBA"))[:, :, 3].astype(np.int16)


def load_sheet_alpha(direction: str) -> np.ndarray:
    path = CAST_DIR / f"guard_walk_{direction}.webp"
    if not path.exists():
        raise FileNotFoundError(str(path))
    return np.asarray(Image.open(path).convert("RGBA")).astype(np.int16)


def measure_sheet(
    direction: str,
    sheet: Image.Image,
    still_alpha: np.ndarray,
    *,
    enforce_rebuilt_height: bool = True,
) -> dict:
    """单方向验收：核心比例判定全部委托 `walk_sheet_common`（与 repair 检查端同一套）。"""
    violations: list[str] = []
    warnings: list[str] = []
    width, height = sheet.size
    if width != FRAME_W * FRAMES:
        violations.append(f"{direction}: sheet 宽 {width} ≠ {FRAME_W}×{FRAMES}")
    if height != FRAME_H:
        violations.append(f"{direction}: sheet 高 {height} ≠ {FRAME_H}")
    arr = np.asarray(sheet.convert("RGBA")).astype(np.int16)
    frame_alphas = [arr[:, index * FRAME_W : (index + 1) * FRAME_W, 3] for index in range(FRAMES)]
    m = sheet_ratio_metrics(still_alpha, frame_alphas, FRAME_W, FRAME_H, FIGURE_BOTTOM)
    violations.extend(ratio_violations("guard", direction, m))
    if m["marginOutOfBand"]:
        violations.append(
            f"{direction}: 内容贴边帧 {m['marginOutOfBand']}（最小留白 {m['minMargin']}px < 1）"
        )
    if m["heightDev"] is not None and m["heightDev"] > REBUILT_HEIGHT_DEV_MAX:
        message = (
            f"{direction}: 行走身高 {m['walkHeight']} vs 静态 {m['stillHeight']}"
            f"（偏差 {m['heightDev'] * 100:.1f}% > 2%）"
        )
        (violations if enforce_rebuilt_height else warnings).append(
            message if enforce_rebuilt_height else message + "，由 walkHeightByDir 运行时等比补偿"
        )
    return {"direction": direction, "width": width, "height": height, **m, "violations": violations, "warnings": warnings}


def mirror_stats(direction: str, reference: str) -> dict:
    """逐帧镜像对：左向第 i 帧 vs 基准第 i 帧的水平翻转（alpha 平均绝对差）。"""
    a = load_sheet_alpha(direction)
    b = load_sheet_alpha(reference)
    diffs: list[float] = []
    for index in range(FRAMES):
        fa = a[:, index * FRAME_W : (index + 1) * FRAME_W, 3].astype(np.float32)
        fb = b[:, index * FRAME_W : (index + 1) * FRAME_W, 3][:, ::-1].astype(np.float32)
        diffs.append(float(np.abs(fa - fb).mean()))
    return {
        "pair": f"{direction}:{reference}",
        "meanAbsAlphaDiff": round(float(np.mean(diffs)), 3),
        "maxFrameAbsAlphaDiff": round(float(np.max(diffs)), 3),
    }


def check_all() -> dict:
    reports: dict[str, dict] = {}
    violations: list[str] = []
    warnings: list[str] = []
    for direction in ALL_DIRS:
        still_alpha = load_still_alpha(direction)
        sheet = Image.open(CAST_DIR / f"guard_walk_{direction}.webp").convert("RGBA")
        rep = measure_sheet(direction, sheet, still_alpha, enforce_rebuilt_height=direction in REBUILT)
        reports[direction] = rep
        violations.extend(rep["violations"])
        warnings.extend(rep["warnings"])
    mirrors: list[dict] = []
    for direction, reference in MIRROR_PAIRS:
        ms = mirror_stats(direction, reference)
        mirrors.append(ms)
        if ms["meanAbsAlphaDiff"] > MIRROR_ALPHA_TOL:
            violations.append(
                f"镜像对 {ms['pair']}：翻转后 alpha 平均差 {ms['meanAbsAlphaDiff']} > {MIRROR_ALPHA_TOL}"
            )
    return {
        "ok": not violations,
        "frameWidth": FRAME_W,
        "frameCount": FRAMES,
        "sheetWidth": FRAME_W * FRAMES,
        "thresholds": {**PROPORTION_THRESHOLDS, "mirrorAlphaTol": MIRROR_ALPHA_TOL},
        "directions": reports,
        "mirrors": mirrors,
        "violations": violations,
        "warnings": warnings,
    }


# ---------------------------------------------------------------- 重建（仅维护者本机 --apply）


def fit_guard_frames(
    frames: list[np.ndarray],
    static_h: int,
    static_body_width: int,
    *,
    cell_w: int = 384,
    frame_w: int = FRAME_W,
) -> tuple[list[Image.Image], dict]:
    """只纵向等比 + 整向统一横向系数（body_width 基准，头肩一起缩放；不碰 bbox 宽）。"""
    boxes = [content_bbox(frame[..., 3]) for frame in frames]
    heights = [box[3] - box[1] for box in boxes if box]
    if not heights:
        raise RuntimeError("没有可用帧")
    scale = static_h / float(np.median(heights))
    temps: list[Image.Image] = []
    for frame, box in zip(frames, boxes):
        cell = Image.new("RGBA", (cell_w, FRAME_H), (0, 0, 0, 0))
        if box is None:
            temps.append(cell)
            continue
        crop = Image.fromarray(frame.astype(np.uint8), "RGBA").crop(box)
        nw, nh = max(1, round(crop.width * scale)), max(1, round(crop.height * scale))
        crop = crop.resize((nw, nh), Image.LANCZOS)
        hx = head_center_x(frame) or ((box[0] + box[2]) / 2.0)
        dx = int(round(cell_w / 2 - (hx - box[0]) * scale))
        if dx < 0 or dx + nw > cell_w:
            raise RuntimeError(f"工作单元过窄：dx={dx} nw={nw} cell_w={cell_w}")
        cell.alpha_composite(crop, (dx, FIGURE_BOTTOM - nh))
        temps.append(cell)

    raw_bws = [v for v in (body_width(np.asarray(cell)[..., 3].astype(np.int16)) for cell in temps) if v]
    if not raw_bws:
        raise RuntimeError("量不到原始头肩带")
    raw_median_bw = float(np.median(raw_bws))
    factor_ideal = max(0.4, min(1.5, static_body_width / raw_median_bw))
    # 帧宽是硬约束：192 帧宽半宽 96、至少留 1.5px → 内容相对中心最大外延 ≤94.5px；
    # 理想系数会让个别迈步最大帧贴边时，只允许**整向**向下微收（不是逐帧缩放）。
    max_half_extent = 0.0
    for cell in temps:
        _, xs = np.where(np.asarray(cell)[..., 3].astype(np.int16) > 8)
        if len(xs):
            max_half_extent = max(max_half_extent, float(cell_w / 2 - xs.min()), float(xs.max() + 1 - cell_w / 2))
    allowed = (frame_w / 2 - FIT_MARGIN_TARGET) / max_half_extent if max_half_extent else factor_ideal
    factor = max(0.4, min(factor_ideal, allowed))
    scaled_w = max(1, round(cell_w * factor))
    out: list[Image.Image] = []
    for cell in temps:
        scaled = cell.resize((scaled_w, FRAME_H), Image.LANCZOS)
        canvas = Image.new("RGBA", (frame_w, FRAME_H), (0, 0, 0, 0))
        if scaled_w >= frame_w:
            left = (scaled_w - frame_w) // 2
            canvas.alpha_composite(scaled.crop((left, 0, left + frame_w, FRAME_H)), (0, 0))
        else:
            canvas.alpha_composite(scaled, ((frame_w - scaled_w) // 2, 0))
        out.append(canvas)
    return out, {
        "scale": round(scale, 4),
        "cellWidth": cell_w,
        "rawBodyWidthMedian": round(raw_median_bw, 2),
        "staticBodyWidth": static_body_width,
        "widthFactorIdeal": round(factor_ideal, 4),
        "widthFactor": round(factor, 4),
        "widthFactorClampedForMargin": bool(factor < factor_ideal - 1e-4),
        "maxHalfExtent": round(max_half_extent, 2),
        "scaledCellWidth": scaled_w,
        "staticHeight": static_h,
    }


def frames_to_sheet(frames: list[Image.Image]) -> Image.Image:
    sheet = Image.new("RGBA", (FRAME_W * FRAMES, FRAME_H), (0, 0, 0, 0))
    for index, frame in enumerate(frames):
        sheet.paste(frame, (index * FRAME_W, 0))
    return sheet


def rebuild_base(direction: str, video_key: str, project: Path) -> dict:
    still_alpha = load_still_alpha(direction)
    sbox = bbox128(still_alpha)
    static_h = sbox[3] - sbox[1]
    static_bw = int(body_width(still_alpha) or 0)
    video = project / "videos" / f"{video_key}.mp4"
    if not video.exists():
        raise SystemExit(f"缺 raw 视频：{video}（只有维护者本机 --apply 需要；CI 只跑 --check）")
    with tempfile.TemporaryDirectory() as tmp:
        files = load_frames(video, Path(tmp), preserve_aspect=True)
        raw = [key_frame_raw(path) for path in files]
    usable = [not is_clipped(frame) for frame in raw]
    thumbs = [thumb(frame) for frame in raw]
    start, lag, closure = find_cycle(thumbs, usable)
    picks = periodic_pose_picks(start, lag, len(raw), FRAMES)
    frames = [despill_edges(raw[index]) for index in picks]
    out_frames, info = fit_guard_frames(frames, static_h, static_bw)
    sheet = frames_to_sheet(out_frames)
    # 写前自检与检查端同一套 `measure_sheet`：任何比例/逐帧/脚底/留白违规都不落盘。
    rep = measure_sheet(direction, sheet, still_alpha)
    if rep["violations"]:
        raise SystemExit(
            "重建结果自检失败（未写盘）：\n  - " + "\n  - ".join(rep["violations"])
            + "\n  若提示留白 <1px，请评估是否把 guard.walkFrameWidth 改为 200（需同步 keys.ts 与 repair 工具 SHEET_FRAME_W）。"
        )
    sheet.save(CAST_DIR / f"guard_walk_{direction}.webp", "WEBP", quality=92, method=6)
    info.update(
        {
            "direction": direction,
            "video": str(video),
            "cycle": {"start": start, "length": lag, "closure": round(closure, 3)},
            "picked": picks,
            "frames": len(files),
            "walkHeight": rep["walkHeight"],
            "walkBodyWidth": rep["walkBodyWidth"],
            "widthRatio": rep["widthRatio"],
            "torsoRatio": rep["torsoRatio"],
            "minMargin": rep["minMargin"],
            "footBottomMin": rep["footBottomMin"],
            "footBottomMax": rep["footBottomMax"],
        }
    )
    return info


def apply_all(project: Path) -> dict:
    log: dict = {"bases": [], "mirrors": []}
    for direction, video_key in BASES:
        log["bases"].append(rebuild_base(direction, video_key, project))
    for direction, reference in MIRROR_OF.items():
        base_sheet = Image.open(CAST_DIR / f"guard_walk_{reference}.webp").convert("RGBA")
        mirror_sheet_frames(base_sheet, FRAME_W, FRAME_H, FRAMES).save(
            CAST_DIR / f"guard_walk_{direction}.webp", "WEBP", quality=92, method=6
        )
        log["mirrors"].append({"direction": direction, "mirrorOf": reference})
    report = check_all()
    log["check"] = report
    if not report["ok"]:
        raise SystemExit("重建后 --check 未通过：\n  - " + "\n  - ".join(report["violations"]))
    return log


# ---------------------------------------------------------------- 负例自检


def _resize_sheet(sheet: Image.Image, factor: float, only: int | None = None) -> Image.Image:
    """逐帧绕中心横向缩放；`only` 指定时只改那一帧（模拟单帧异常）。"""
    out = sheet.copy()
    for index in range(FRAMES):
        if only is not None and index != only:
            continue
        frame = sheet.crop((index * FRAME_W, 0, (index + 1) * FRAME_W, FRAME_H))
        nw = max(1, round(FRAME_W * factor))
        resized = frame.resize((nw, FRAME_H), Image.LANCZOS)
        cell = Image.new("RGBA", (FRAME_W, FRAME_H), (0, 0, 0, 0))
        if nw >= FRAME_W:
            left = (nw - FRAME_W) // 2
            cell.alpha_composite(resized.crop((left, 0, left + FRAME_W, FRAME_H)), (0, 0))
        else:
            cell.alpha_composite(resized, ((FRAME_W - nw) // 2, 0))
        out.paste(cell, (index * FRAME_W, 0))
    return out


def self_test() -> dict:
    """用当前已修好的 guard 素材做合成负例，证明各护栏真的会红（CI 不读本机视频）。"""
    still_alpha = load_still_alpha("right")
    good = Image.open(CAST_DIR / "guard_walk_right.webp").convert("RGBA")
    good_alpha = np.asarray(good).astype(np.int16)
    clean = measure_sheet("right", good, still_alpha)
    clean_mirror = mirror_stats("left", "right")

    thin = measure_sheet("right", _resize_sheet(good, 0.80), still_alpha)
    fat = measure_sheet("right", _resize_sheet(good, 1.30), still_alpha)
    one = measure_sheet("right", _resize_sheet(good, 0.78, only=7), still_alpha)

    # 脚底移位：第 3 帧整体上移 8px
    shift = good.copy()
    fr3 = good.crop((3 * FRAME_W, 0, 4 * FRAME_W, FRAME_H))
    cell = Image.new("RGBA", (FRAME_W, FRAME_H), (0, 0, 0, 0))
    cell.alpha_composite(fr3, (0, -8))
    shift.paste(cell, (3 * FRAME_W, 0))
    shift_rep = measure_sheet("right", shift, still_alpha)

    # 刚性带/躯干量不到：第 7 帧头部几乎整段挖空（只留顶部 3px 帽檐），5%–30% 带没有实心行
    # → body_width 返回 None；必须按原帧号 7 判异常，不能被过滤后静默跳过/错位。
    headless = good.copy()
    fr7 = np.array(good.crop((7 * FRAME_W, 0, 8 * FRAME_W, FRAME_H)))
    box7 = bbox128(fr7[..., 3].astype(np.int16))
    y0, y1 = box7[1], box7[3]
    fr7[y0 + 3 : y0 + int(0.38 * (y1 - y0)), :, 3] = 0
    headless.paste(Image.fromarray(fr7, "RGBA"), (7 * FRAME_W, 0))
    headless_rep = measure_sheet("right", headless, still_alpha)

    # 整帧缺失：第 5 帧全透明 → missingFrames=[5]，且逐帧异常列表按原帧号包含 5
    blank = good.copy()
    fr5 = np.array(good.crop((5 * FRAME_W, 0, 6 * FRAME_W, FRAME_H)))
    fr5[..., 3] = 0
    blank.paste(Image.fromarray(fr5, "RGBA"), (5 * FRAME_W, 0))
    blank_rep = measure_sheet("right", blank, still_alpha)

    # 镜像坏：left 用未翻转的 right 冒充
    broken_mirror = {
        "pair": "left:right(broken)",
        "meanAbsAlphaDiff": round(float(np.mean([
            np.abs(
                good_alpha[:, i * FRAME_W : (i + 1) * FRAME_W, 3].astype(np.float32)
                - good_alpha[:, i * FRAME_W : (i + 1) * FRAME_W, 3][:, ::-1].astype(np.float32)
            ).mean() for i in range(FRAMES)
        ])), 3),
    }

    # 旧历史路径复现：旧 normalize-walk-sheet.py 用「静态 bbox 宽 / 行走帧 bbox 宽中位数」做整向系数；
    # 对已修好的 right 再喂一遍，会把它重新压瘦成 widthRatio≈0.8 → 必须被同一套 ratio_violations 拒绝。
    still_box = bbox128(still_alpha)
    static_bbox_w = still_box[2] - still_box[0]
    median_bbox_w = float(np.median([
        (lambda b: b[2] - b[0])(bbox128(good_alpha[:, i * FRAME_W : (i + 1) * FRAME_W, 3]))
        for i in range(FRAMES)
    ]))
    legacy_factor = static_bbox_w / median_bbox_w
    legacy = measure_sheet("right", _resize_sheet(good, legacy_factor), still_alpha)

    detected = {
        "detectedThin": any("走/站头肩带比" in v for v in thin["violations"]),
        "detectedFat": any("走/站头肩带比" in v for v in fat["violations"]),
        "detectedFrameOutlier": 7 in one["frameWidthOutOfBand"] and not any("走/站头肩带比" in v for v in one["violations"]),
        "detectedFootShift": 3 in shift_rep["footOutOfBand"],
        "detectedBrokenMirror": broken_mirror["meanAbsAlphaDiff"] > MIRROR_ALPHA_TOL,
        "detectedLegacyBboxPath": legacy_factor < 1.0 and any("走/站头肩带比" in v for v in legacy["violations"]),
        "detectedUnmeasurableBand": (
            7 in headless_rep["invalidBandFrames"]
            and 7 in headless_rep["frameWidthOutOfBand"]
            and any("刚性带/躯干量不到" in v for v in headless_rep["violations"])
        ),
        "detectedMissingFrame": (
            5 in blank_rep["missingFrames"]
            and 5 in blank_rep["frameWidthOutOfBand"]
            and any("空帧 [5]" in v for v in blank_rep["violations"])
        ),
    }
    return {
        "detected": bool(not clean["violations"] and all(detected.values())),
        "cleanWidthRatio": clean["widthRatio"],
        "cleanFrameRatioRange": [clean["frameWidthRatioMin"], clean["frameWidthRatioMax"]],
        "cleanMirrorDiff": clean_mirror["meanAbsAlphaDiff"],
        "thinWidthRatio": thin["widthRatio"],
        "fatWidthRatio": fat["widthRatio"],
        "oneFrameWidthRatio": one["widthRatio"],
        "oneFrameOutOfBand": one["frameWidthOutOfBand"],
        "shiftFootOutOfBand": shift_rep["footOutOfBand"],
        "brokenMirrorDiff": broken_mirror["meanAbsAlphaDiff"],
        "legacyBboxFactor": round(legacy_factor, 3),
        "legacyBboxWidthRatio": legacy["widthRatio"],
        "unmeasurableBandFrames": headless_rep["invalidBandFrames"],
        "unmeasurableFrameOutOfBand": headless_rep["frameWidthOutOfBand"],
        "missingFrameFrames": blank_rep["missingFrames"],
        "missingFrameOutOfBand": blank_rep["frameWidthOutOfBand"],
        **detected,
    }


def _print_human(report: dict) -> None:
    print("方向        walk h  static h  walkBW staticBW  widthRatio  torsoRatio  逐帧比范围            脚底      留白")
    for direction in ALL_DIRS:
        rep = report["directions"][direction]
        print(
            f"{direction:11s} {rep.get('walkHeight', 0):5d}   {rep.get('stillHeight', 0):5d}   "
            f"{rep.get('walkBodyWidth', 0):6.1f} {rep.get('stillBodyWidth', 0):6.0f}   "
            f"{rep.get('widthRatio', 0) or 0:8.3f}   {rep.get('torsoRatio', 0) or 0:8.3f}  "
            f"{rep.get('frameWidthRatioMin', 0) or 0:.3f}..{rep.get('frameWidthRatioMax', 0) or 0:.3f}   "
            f"{rep.get('footBottomMin', 0)}–{rep.get('footBottomMax', 0)}  {rep.get('minMargin', 0)}px"
        )
    for m in report["mirrors"]:
        print(f"[mirror] {m['pair']:20s} mean|Δα|={m['meanAbsAlphaDiff']:.3f} max={m['maxFrameAbsAlphaDiff']:.3f}")
    for w in report["warnings"]:
        print(f"[warn] {w}")
    if report["violations"]:
        print("[fail] 违规：")
        for v in report["violations"]:
            print("  - " + v)
    else:
        print("[ok] guard 走帧比例 / 逐帧 / 脚底 / 留白 / 镜像自检通过")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true", help="只读检查已入库 guard 素材（不读本机视频）")
    parser.add_argument("--apply", action="store_true", help="从本地 raw v2 视频重建 4 张 guard 走帧（需 ffmpeg）")
    parser.add_argument("--self-test", action="store_true", help="合成负例证明检查会红")
    parser.add_argument("--project", default=str(PROJECT), help="素材大师 raw 项目目录（仅 --apply 使用）")
    parser.add_argument("--json", action="store_true")
    args = parser.parse_args()

    if args.self_test:
        result = self_test()
        print(json.dumps(result, ensure_ascii=False) if args.json else result)
        return 0 if result["detected"] else 1
    if args.apply:
        log = apply_all(Path(args.project))
        if args.json:
            print(json.dumps(log, ensure_ascii=False))
        else:
            for base in log["bases"]:
                print(
                    f"[ok] {base['direction']}: cycle f{base['cycle']['start']}+{base['cycle']['length']} closure {base['cycle']['closure']}"
                    f" factor ×{base['widthFactor']} height {base['walkHeight']} bodyW {base['walkBodyWidth']} ratio {base['widthRatio']}"
                    f" margin {base['minMargin']}px foot {base['footBottomMin']}–{base['footBottomMax']}"
                )
            for mirror in log["mirrors"]:
                print(f"[ok] {mirror['direction']} = per-frame mirror of {mirror['mirrorOf']}")
            _print_human(log["check"])
        return 0
    report = check_all()
    if args.json:
        print(json.dumps(report, ensure_ascii=False))
    else:
        _print_human(report)
    return 0 if report["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main())