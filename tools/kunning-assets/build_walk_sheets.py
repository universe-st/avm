#!/usr/bin/env python3
"""蒋妃 8 向行走 sheet（18 帧 × 224×400，WebP q92，总宽 4032 ≤ 4096）。

2026-12-30 正常头身比重制版（gen-jiangfei）：
- 项目/静态目录/输出目录/报告路径全部 CLI 参数化（不再写死旧 Q 版项目 pmy8qfxxe036485）；
- 修正旧版 `FIGURE_CX = 160` 在 224 宽画布被右边界 `222-width` 钳住导致整列偏右 20~30px 的 bug：
  行走中心恒为 `FRAME_W // 2`（224 → 112），每帧以头部中心（上 18% 带中心）锚定到 112；
- 解码用 `scale=768:-2` 保持视频原始宽高比（skill §7 坑 22，不把 3:4 视频塞进正方形拉宽）；
- 绿度软键（GREEN_LOW=70 / GREEN_HIGH=190）+ eg.prepare 连通块去噪/去污 + 满量 despill（g=min(g,max(r,b))）；
- 周期搜索 lag 20–40（闭集缩略图分挑候选）→ 成品级接缝重挑（lag±2 / start±3 + 多候选窗口）；
- 对齐：整向基准缩放（scale-trend ±12% 拉平镜头推拉）+ 等比帧高微归一（371±1 内、等比 s_x=s_y 绝不横向压瘦）
  + 头心 x 对 112 + 脚底 394；仅当走/站刚性头肩带 `body_width` 比值偏离 [0.92,1.08] 时施加**整向统一**的横向校准
  系数使比值回到 ~1.0（校准前后都写入报告，严禁逐帧横向缩放）。

用法示例（先写临时目录做 QA）：
  python3 tools/kunning-assets/build_walk_sheets.py \
    --project ~/.dsh/game-material-master/projects/<newPid> \
    --static-dir .evidence/kunning-opt/jiangfei/staging \
    --out .evidence/kunning-opt/jiangfei/staging \
    --out-report .evidence/kunning-opt/jiangfei/walk-report.json
"""
from __future__ import annotations

import argparse
import importlib.util
import json
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_PROJECT = Path.home() / ".dsh/game-material-master/projects/pmy8qfxxe036485"
DEFAULT_OUT_DIR = ROOT / "public/assets/img/character/kunning/jiangfei"
EV = ROOT / ".evidence/kunning-assets"

FRAME_W, FRAME_H = 224, 400
FRAMES = 18
FIGURE_H = 371
FIGURE_BOTTOM = 394
MARGIN = 2
GREEN_LOW, GREEN_HIGH = 70.0, 190.0
DESPILL = 0.9
WORK = 768
ALPHA_CUTOFF = 60
THUMB = (64, 160)
LAG_MIN, LAG_MAX = 20, 40


def load_mod(name: str, rel: str):
    spec = importlib.util.spec_from_file_location(name, ROOT / rel)
    mod = importlib.util.module_from_spec(spec)
    assert spec and spec.loader
    sys.modules[name] = mod
    spec.loader.exec_module(mod)
    return mod


eg = load_mod("walk_eg", "tools/make-eunuch-guard-attack.py")
wsc = load_mod("walk_common", "tools/walk_sheet_common.py")

# 游戏方向 -> sprite 项目视频目录名（源视频命名 front/back/left/right/downLeft/downRight/upLeft/upRight）
DIR_MAP = {
    "down": "front",
    "down_left": "downLeft",
    "down_right": "downRight",
    "left": "left",
    "right": "right",
    "up": "back",
    "up_left": "upLeft",
    "up_right": "upRight",
}

DEFAULT_MIRROR_MAP = "down_right=down_left,up_right=up_left"


def parse_kv_map(spec: str) -> dict[str, str]:
    out: dict[str, str] = {}
    for item in (spec or "").split(","):
        item = item.strip()
        if not item:
            continue
        k, v = item.split("=", 1)
        out[k.strip()] = v.strip()
    return out


def extract_rgb(video: Path, out: Path) -> list[Path]:
    if out.exists():
        shutil.rmtree(out)
    out.mkdir(parents=True)
    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error", "-i", str(video), "-vf", f"scale={WORK}:-2", str(out / "f%03d.png")],
        check=True,
    )
    return sorted(out.glob("f*.png"))


def frame_bg_stats(rgb: np.ndarray) -> dict:
    h, w, _ = rgb.shape
    border = np.concatenate([
        rgb[:24, :, :].reshape(-1, 3), rgb[-24:, :, :].reshape(-1, 3),
        rgb[:, :24, :].reshape(-1, 3), rgb[:, -24:, :].reshape(-1, 3),
    ]).astype(np.float32)
    gn = border[:, 1] - np.maximum(border[:, 0], border[:, 2])
    med = np.median(border, axis=0)
    return {
        "greenFrac": float((gn > 160).mean()), "medianGreen": float(np.median(gn)), "minGreen": float(gn.min()),
        "medianRGB": [int(med[0]), int(med[1]), int(med[2])],
    }


def key_fast(rgb: np.ndarray) -> np.ndarray:
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    greenness = g - np.maximum(r, b)
    alpha = np.clip((GREEN_HIGH - greenness) / (GREEN_HIGH - GREEN_LOW) * 255.0, 0, 255)
    spill = np.clip(g - np.maximum(r, b), 0, None)
    out_rgb = rgb.copy()
    out_rgb[..., 1] = np.clip(g - spill * DESPILL, 0, 255)
    return np.dstack([out_rgb, alpha]).astype(np.uint8)


def prep_full(rgba_fast: np.ndarray) -> np.ndarray:
    """完整连通块清理 + 边缘去污（仅对入选候选帧调用）。"""
    cleaned, _, _ = eg.prepare(rgba_fast)
    a = cleaned[..., 3].copy()
    a[:4] = 0; a[-4:] = 0; a[:, :4] = 0; a[:, -4:] = 0
    cleaned[..., 3] = a
    return cleaned


def bbox_of(rgba: np.ndarray, ignore_edge: int = 4) -> tuple[int, int, int, int] | None:
    a = rgba[..., 3].copy()
    a[:ignore_edge] = 0
    a[-ignore_edge:] = 0
    a[:, :ignore_edge] = 0
    a[:, -ignore_edge:] = 0
    ys, xs = np.where(a > ALPHA_CUTOFF)
    if len(ys) < 100:
        return None
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1


def is_clipped(rgba: np.ndarray, margin: int = 2) -> bool:
    a = rgba[..., 3]
    return bool((a[:, :margin] > ALPHA_CUTOFF).any() or (a[:, -margin:] > ALPHA_CUTOFF).any())


def thumb_of(rgba: np.ndarray) -> np.ndarray | None:
    box = bbox_of(rgba)
    if box is None:
        return None
    return np.asarray(Image.fromarray(rgba).crop(box).resize(THUMB, Image.LANCZOS).convert("L"), dtype=np.float32)


def find_cycle_candidates(thumbs, usable, lag_min, lag_max, top_k: int = 10):
    scored = []
    for require_clean in (True, False):
        for lag in range(lag_min, lag_max + 1):
            for s in range(0, len(thumbs) - lag):
                if require_clean and not all(usable[s:s + lag + 1]):
                    continue
                a, b = thumbs[s], thumbs[s + lag]
                if a is None or b is None:
                    continue
                score = float(np.abs(a - b).mean())
                scored.append((score, s, lag))
        if scored:
            scored.sort()
            picked = []
            # 去重：起点差 >4 或 lag 差 >2 才保留为独立候选窗口
            for item in scored:
                if all(abs(item[1] - p[1]) > 4 or abs(item[2] - p[2]) > 2 for p in picked):
                    picked.append(item)
                if len(picked) >= top_k:
                    break
            return picked
    return [(float("nan"), 0, max(lag_min, min(lag_max, 24)))]


def frame_metrics_list(cells: list[Image.Image]) -> list[dict]:
    out = []
    for n, c in enumerate(cells):
        a = np.asarray(c).astype(np.int32)
        al = a[..., 3]
        ys, xs = np.where(al > 60)
        box = [int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1] if len(xs) else [0, 0, 0, 0]
        semi = (al > 0) & (al <= 128)
        excess = np.maximum(0, a[..., 1] - np.maximum(a[..., 0], a[..., 2]))
        out.append({
            "index": n, "bbox": box,
            "h": box[3] - box[1], "w": box[2] - box[0], "bottom": box[3],
            "cx": round((box[0] + box[2]) / 2, 1),
            "marginLeft": box[0], "marginRight": FRAME_W - box[2],
            "marginTop": box[1], "marginBottom": FRAME_H - box[3],
            # 头顶最上面一行（alpha>60）的不透明宽度：正常圆头顶发冠约 8–27px（站立图 9–16px），
            # 被水平裁切时会整条变平（≥45px）。用于防「头上被切了一刀」回归。
            "topRowOpaque": int((al[box[1]] > 60).sum()) if len(xs) else 0,
            "edgeGreenP95": round(float(np.percentile(excess[semi], 95)), 1) if semi.any() else 0.0,
            "greenDominantPx": int(((a[..., 1] > a[..., 0] + 40) & (a[..., 1] > a[..., 2] + 40) & (al > 0)).sum()),
        })
    return out


def compose_cells(
    frames_rgba: list[np.ndarray],
    still_bw: int,
    still_h: int,
    scale_trend: bool = True,
    scale_trend_max: float = 0.12,
) -> tuple[list[Image.Image], dict]:
    """整向一次基准 + 等比帧高微归一（369–373 内，s_x=s_y 绝不横向压扁）+ 头心对 112 + 脚底 394。"""
    base_boxes = [bbox_of(f) for f in frames_rgba]
    if any(b is None for b in base_boxes):
        raise RuntimeError("compose 窗口含空帧")

    # 1) scale-trend：按线性高度趋势把每帧等比缩回窗口中心高度，并中性化脚底漂移趋势
    work_frames: list[np.ndarray] = []
    trend_info = None
    n = len(frames_rgba)
    if scale_trend and n >= 4:
        heights = np.array([b[3] - b[1] for b in base_boxes], dtype=np.float64)
        feet_x = np.array([(b[0] + b[2]) / 2 for b in base_boxes], dtype=np.float64)
        feet_y = np.array([b[3] for b in base_boxes], dtype=np.float64)
        t = np.arange(n, dtype=np.float64)
        mid_t = (n - 1) / 2.0

        def trend(v):
            s, ic = np.polyfit(t, v, 1)
            return s * t + ic, float(np.polyval([s, ic], mid_t))

        ht, hm = trend(heights)
        xt, xm = trend(feet_x)
        yt, ym = trend(feet_y)
        factors = np.clip(hm / ht, 1 - scale_trend_max, 1 + scale_trend_max)
        shift_x = xm - xt
        shift_y = ym - yt
        scaled_sizes = []
        for idx, (frame, box) in enumerate(zip(frames_rgba, base_boxes)):
            x0, y0, x1, y1 = box
            w, h = x1 - x0, y1 - y0
            fac = float(factors[idx])
            scaled_sizes.append((max(1, round(w * fac)), max(1, round(h * fac))))
        # 2026-12-31 修复：旧版固定脚底基准 600，遇到较高的源人物（缩放后 >600px）出现 py<0，
        # alpha_composite 静默把头顶水平裁掉一条。现在画布按最高帧留出头顶/脚下留白，
        # 任何一帧越过画布边界都直接抛错，绝不再静默裁切。
        headroom, footroom = 128, 128
        baseline_y = max(s[1] for s in scaled_sizes) + headroom
        cw_max = max(max(f.shape[1] for f in frames_rgba), max(s[0] for s in scaled_sizes)) + 256
        ch_max = baseline_y + footroom
        for idx, (frame, box) in enumerate(zip(frames_rgba, base_boxes)):
            x0, y0, x1, y1 = box
            size = scaled_sizes[idx]
            cr = Image.fromarray(frame).crop(box)
            cr = cr.resize(size, Image.Resampling.LANCZOS)
            canvas = Image.new("RGBA", (cw_max, ch_max), (0, 0, 0, 0))
            px = int(round(cw_max / 2 - size[0] / 2 + shift_x[idx]))
            py = int(round(baseline_y + shift_y[idx] - size[1]))
            if px < 0 or py < 0 or px + size[0] > cw_max or py + size[1] > ch_max:
                raise RuntimeError(
                    f"scale-trend 画布不足，人物会被裁切: px={px} py={py} size={size} canvas={(cw_max, ch_max)}"
                )
            canvas.alpha_composite(cr, (px, py))
            work_frames.append(np.asarray(canvas))
        drift = float((factors[-1] - factors[0]) * 100)
        trend_info = {"driftPct": round(drift, 2), "factors": [round(float(x), 4) for x in factors]}
    else:
        work_frames = frames_rgba

    wboxes = [bbox_of(f) for f in work_frames]
    assert all(b is not None for b in wboxes)
    hs = np.array([b[3] - b[1] for b in wboxes], dtype=np.float64)
    h_med = float(np.median(hs))
    s_base = FIGURE_H / h_med

    max_content_w = FRAME_W - 2 * MARGIN  # 220 → x∈[2,222)，inclusive max ≤221

    # 在 resize 后 crop 上直接量 body_width（行跨度平移不变，无需先拼整 cell）
    def render(nhs: list[int], width_factor: float) -> tuple[list[Image.Image], list[int | None], list[int]]:
        cells: list[Image.Image] = []
        bws_out: list[int | None] = []
        ws_out: list[int] = []
        for f, b, nh in zip(work_frames, wboxes, nhs):
            x0, y0, x1, y1 = b
            wi, hi = x1 - x0, y1 - y0
            s_y = nh / hi
            nw = max(1, int(round(wi * s_y * width_factor)))
            cr = Image.fromarray(f).crop((x0, y0, x1, y1)).resize((nw, nh), Image.Resampling.LANCZOS)
            ca_full = np.asarray(cr)[..., 3]
            bws_out.append(wsc.body_width(ca_full))
            ws_out.append(nw)
            band_h = max(8, int(nh * 0.18))
            xs_h = np.where(ca_full[:band_h] > 60)[1]
            hx_in_crop = (float(xs_h.min() + xs_h.max()) / 2.0) if len(xs_h) else nw / 2.0
            dx = int(round(FRAME_W / 2.0 - hx_in_crop))
            dy = int(FIGURE_BOTTOM - nh)
            dx = max(MARGIN, min(FRAME_W - MARGIN - nw, dx))
            cell = Image.new("RGBA", (FRAME_W, FRAME_H), (0, 0, 0, 0))
            cell.alpha_composite(cr, (dx, dy))
            cells.append(cell)
        return cells, bws_out, ws_out

    nhs_init = [int(np.clip(round(h * s_base), FIGURE_H - 1, FIGURE_H + 1)) for h in hs]
    _, probe_bws, probe_ws = render(nhs_init, 1.0)
    bws_valid = [b for b in probe_bws if b]
    raw_bw_med = float(np.median(bws_valid)) if bws_valid else float(still_bw)
    raw_ratio = (raw_bw_med / still_bw) if still_bw else 1.0
    width_factor = 1.0
    if still_bw and not (0.92 <= raw_ratio <= 1.08):
        width_factor = float(np.clip(1.0 / raw_ratio, 0.88, 1.15))

    nh_target_base = [int(np.clip(round(h * s_base), FIGURE_H - 1, FIGURE_H + 1)) for h in hs]
    max_w_est = max(probe_ws) * width_factor if probe_ws else 1.0
    if max_w_est > max_content_w:
        shrink = max_content_w / max_w_est
        nh_target_base = [max(1, int(round(nh * shrink))) for nh in nh_target_base]

    # 环形 3 点平滑 + 中位数 ±2 收敛（保证成品高差 ≤4px，且每帧等比缩放不压瘦）
    smoothed = []
    for i in range(n):
        avg = 0.25 * nh_target_base[(i - 1) % n] + 0.5 * nh_target_base[i] + 0.25 * nh_target_base[(i + 1) % n]
        smoothed.append(int(round(avg)))
    med_nh = int(round(float(np.median(smoothed))))
    final_nhs = [int(np.clip(v, med_nh - 2, med_nh + 2)) for v in smoothed]

    cells, _, _ = render(final_nhs, width_factor)
    # 满量 despill（g=min(g,max(r,b))，不动 alpha）
    cells = [despill_cell(c) for c in cells]
    meta = {
        "unionBasis": "whole-direction base scale + per-frame isotropic height micro-normalize (aspect-preserving)",
        "sBase": round(s_base, 5),
        "widthFactor": round(width_factor, 5),
        "widthFactorReason": "identity (body_width ratio already within [0.92,1.08])" if width_factor == 1.0 else "uniform whole-direction body_width calibration",
        "rawBodyWidthRatio": round(raw_ratio, 4),
        "staticBodyWidth": still_bw,
        "figureCXPixels": FRAME_W // 2,
        "frameHeadCenterTargetX": FRAME_W / 2.0,
        "targetHeights": final_nhs,
        "scaleLimit": "isotropic-never-squash",
        "trend": trend_info,
    }
    return cells, meta


def loop_seam_fast(cells, size=(40, 100)):
    grays = [np.asarray(c.convert("L").resize(size, Image.Resampling.BILINEAR), dtype=np.float32) for c in cells]
    diffs = [float(np.abs(grays[i + 1] - grays[i]).mean()) for i in range(len(grays) - 1)]
    seam = float(np.abs(grays[0] - grays[-1]).mean())
    return seam, (float(np.mean(diffs)) if diffs else 0.0)


def loop_seam(cells):
    grays = [np.asarray(c.convert("L").filter(ImageFilter.GaussianBlur(1.5)).resize((80, 200), Image.Resampling.LANCZOS), dtype=np.float32) for c in cells]
    diffs = [float(np.abs(grays[i + 1] - grays[i]).mean()) for i in range(len(grays) - 1)]
    seam = float(np.abs(grays[0] - grays[-1]).mean())
    return seam, (float(np.mean(diffs)) if diffs else 0.0)


def despill_cell(cell: Image.Image) -> Image.Image:
    arr = np.asarray(cell).astype(np.int16).copy()
    rgb = arr[..., :3]
    excess = np.maximum(0, rgb[..., 1] - np.maximum(rgb[..., 0], rgb[..., 2]))
    rgb[..., 1] -= excess
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGBA")


def score_window(picked_full: list[np.ndarray], still_bw: int, still_h: int) -> dict | None:
    try:
        cells, meta = compose_cells(picked_full, still_bw, still_h, scale_trend=True)
    except Exception:
        return None
    seam, adj = loop_seam_fast(cells)
    seam_ratio = seam / adj if adj > 0 else 999.0
    hs: list[int] = []
    bots: list[int] = []
    ml_list: list[int] = []
    for c in cells:
        al = np.asarray(c)[..., 3]
        ys, xs = np.where(al > 60)
        if len(xs) == 0:
            return None
        y0, y1 = int(ys.min()), int(ys.max()) + 1
        x0, x1 = int(xs.min()), int(xs.max()) + 1
        hs.append(y1 - y0)
        bots.append(y1)
        ml_list.append(min(x0, FRAME_W - x1))
    min_margin_lr = min(ml_list) if ml_list else 0
    # widthRatio 直接用 compose 阶段量到的原始体宽比（平移不变，口径一致）
    wr = float(meta.get("rawBodyWidthRatio") or 0.0)
    height_spread = (max(hs) - min(hs)) if hs else 999
    foot_bad = sum(1 for b in bots if abs(b - FIGURE_BOTTOM) > 2)
    penalty = 0.0
    penalty += max(0.0, height_spread - 3) * 0.25
    penalty += max(0.0, foot_bad) * 0.4
    penalty += max(0.0, 2 - min_margin_lr) * 1.0
    if not (0.88 <= wr <= 1.15):
        penalty += 5.0
    score = seam_ratio + penalty
    return {
        "score": round(score, 4), "seamFast": round(seam, 3), "adjacentFast": round(adj, 3),
        "seamRatioFast": round(seam_ratio, 3), "heightSpread": int(height_spread), "footBadCount": foot_bad,
        "minMarginLR": min_margin_lr, "widthRatioEst": round(wr, 4),
    }


def build_direction(
    game_dir: str,
    source_key: str,
    project: Path,
    static_dir: Path,
    out_dir: Path,
    tmp_root: Path,
    mirror_source: str | None = None,
    frames_n: int = FRAMES,
) -> dict:
    video = project / "videos" / f"{source_key}.mp4"
    if not video.exists():
        raise FileNotFoundError(video)
    paths = extract_rgb(video, tmp_root / f"{source_key}_{game_dir}")
    rgbs = [np.asarray(Image.open(p).convert("RGB"), dtype=np.float32) for p in paths]
    bg = [frame_bg_stats(rgb) for rgb in rgbs]
    # 纯亮绿背景判定（允许模型略暗一点的纯绿：greenFrac>=0.92 且 medianGreen>=165，且边缘无暗色墙/地板）
    green_ok = [
        s["greenFrac"] >= 0.92 and s["medianGreen"] >= 165 and s["medianRGB"][0] < 65 and s["medianRGB"][2] < 100
        for s in bg
    ]

    still_path = static_dir / f"jiangfei_{game_dir}.png"
    still_im = Image.open(still_path).convert("RGBA")
    still_alpha = np.asarray(still_im)[..., 3]
    sbox = wsc.bbox128(still_alpha.astype(np.int16))
    still_h = int(sbox[3] - sbox[1]) if sbox else FIGURE_H
    still_bw = int(wsc.body_width(still_alpha.astype(np.int16)) or 0)

    # 源帧水平镜像（逐帧翻，不改帧序！）——在抠像前对 RGB 镜像即可
    fast_keyed: list[np.ndarray | None] = []
    thumbs: list[np.ndarray | None] = []
    usable: list[bool] = []
    for i, rgb in enumerate(rgbs):
        frame_rgb = rgb[:, ::-1, :].copy() if mirror_source else rgb
        if not green_ok[i]:
            fast_keyed.append(None)
            thumbs.append(None)
            usable.append(False)
            continue
        rgba = key_fast(frame_rgb)
        box = bbox_of(rgba)
        ok = box is not None and not is_clipped(rgba)
        fast_keyed.append(rgba if ok else None)
        thumbs.append(thumb_of(rgba) if ok else None)
        usable.append(ok)

    cand = find_cycle_candidates(thumbs, usable, LAG_MIN, LAG_MAX, top_k=12)
    # 粗搜：12 个最佳候选 (start,lag) 先各评一次，取前 3 名再做 lag±2/start±3 精细邻域重挑
    coarse_windows: list[tuple[int, int]] = []
    for _, s0, l0 in cand:
        if (s0, l0) not in coarse_windows:
            coarse_windows.append((s0, l0))

    prep_cache: dict[int, np.ndarray | None] = {}

    def get_full(idx: int) -> np.ndarray | None:
        if idx not in prep_cache:
            fk = fast_keyed[idx] if 0 <= idx < len(fast_keyed) else None
            prep_cache[idx] = prep_full(fk) if fk is not None else None
        return prep_cache[idx]

    pool: list[tuple[dict, int, int, list[int]]] = []
    seen_windows: set[tuple[int, int]] = set()
    evaluated = 0

    def evaluate(cs: int, cl: int) -> None:
        nonlocal evaluated
        if (cs, cl) in seen_windows:
            return
        seen_windows.add((cs, cl))
        idx = [min(cs + int(round(i * cl / frames_n)), len(fast_keyed) - 1) for i in range(frames_n)]
        lo, hi = min(idx), max(idx)
        if hi >= len(usable) or not all(usable[lo:hi + 1]):
            return
        picked_full = []
        for i in idx:
            pf = get_full(i)
            if pf is None or bbox_of(pf) is None or is_clipped(pf):
                return
            picked_full.append(pf)
        sc = score_window(picked_full, still_bw, still_h)
        evaluated += 1
        if sc is not None:
            pool.append((sc, cs, cl, idx))

    for cs, cl in coarse_windows:
        evaluate(cs, cl)
    pool.sort(key=lambda item: item[0]["score"])
    seeds = pool[:3]
    fine_windows: list[tuple[int, int]] = []
    for _, s0, l0, _ in seeds:
        for dl in (-2, -1, 0, 1, 2):
            for ds in (-3, -2, -1, 0, 1, 2, 3):
                cs, cl = s0 + ds, l0 + dl
                if LAG_MIN <= cl <= LAG_MAX and cs >= 0:
                    fine_windows.append((cs, cl))
    for cs, cl in fine_windows:
        evaluate(cs, cl)
    pool.sort(key=lambda item: item[0]["score"])
    best = pool[0] if pool else None

    if best is None:
        raise RuntimeError(f"{game_dir}: 没有满足连续纯绿幕与可用性的周期窗口（green_ok={sum(green_ok)}/{len(green_ok)}）")

    best_sc, start, lag, idx = best
    chosen_full = [get_full(i) for i in idx]
    assert all(f is not None for f in chosen_full)
    cells, meta = compose_cells([f for f in chosen_full if f is not None], still_bw, still_h, scale_trend=True)
    seam, adjacent = loop_seam(cells)

    out_dir.mkdir(parents=True, exist_ok=True)
    sheet = Image.new("RGBA", (FRAME_W * frames_n, FRAME_H), (0, 0, 0, 0))
    for n, c in enumerate(cells):
        sheet.alpha_composite(c, (n * FRAME_W, 0))
    out_path = out_dir / f"walk_{game_dir}.webp"
    # 预先给近绿平局像素留 12 级绿通道余量（只动 g 接近或超过 max(r,b) 的像素，不碰朱红/金/肤色），防 WebP 4:2:0 色度回渗
    def pre_guard(cell_im: Image.Image) -> Image.Image:
        arr = np.asarray(cell_im).astype(np.int16).copy()
        rgb = arr[..., :3]
        mx = np.maximum(rgb[..., 0], rgb[..., 2])
        near = (arr[..., 3] > 0) & (rgb[..., 1] > mx - 12)
        rgb[..., 1][near] = np.minimum(rgb[..., 1][near], mx[near] - 12)
        return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGBA")

    # 标准清理（与 eg.clean / kit.clean 同口径）：alpha<16 的不可见像素连同 RGB 归零，避免 WebP 在 alpha≈0 区产生色度噪点
    cleaned_cells = []
    for c in cells:
        ca = np.asarray(c).copy()
        ca[ca[..., 3] < 16] = 0
        cleaned_cells.append(Image.fromarray(ca, "RGBA"))
    cells = [pre_guard(c) for c in cleaned_cells]
    sheet = Image.new("RGBA", (FRAME_W * frames_n, FRAME_H), (0, 0, 0, 0))
    for n, c in enumerate(cells):
        sheet.alpha_composite(c, (n * FRAME_W, 0))
    sheet.save(out_path, "WEBP", quality=92, method=6)
    # 清除 WebP q92 4:2:0 色度子采样在个别边缘像素回渗出的微绿（只动绿通道，不动 alpha，最多 4 轮）
    for _ in range(4):
        raw_back = Image.open(out_path).convert("RGBA")
        arr = np.asarray(raw_back).astype(np.int32)
        al = arr[..., 3]
        bad = (al > 0) & (arr[..., 1] > arr[..., 0] + 35) & (arr[..., 1] > arr[..., 2] + 35)
        if not bad.any():
            break
        by, bx = np.where(bad)
        touched = set()
        for yy, xx in zip(by.tolist(), bx.tolist()):
            touched.add(xx // FRAME_W)
            ci = xx // FRAME_W
            lx = xx % FRAME_W
            src_arr = np.asarray(cells[ci]).astype(np.int32).copy()
            for ny in range(max(0, yy - 2), min(FRAME_H, yy + 3)):
                for nx in range(max(0, lx - 2), min(FRAME_W, lx + 3)):
                    if src_arr[ny, nx, 3] > 0:
                        src_arr[ny, nx, 1] = min(src_arr[ny, nx, 1], max(src_arr[ny, nx, 0], src_arr[ny, nx, 2]) - 18)
            cells[ci] = Image.fromarray(np.clip(src_arr, 0, 255).astype(np.uint8), "RGBA")
        sheet = Image.new("RGBA", (FRAME_W * frames_n, FRAME_H), (0, 0, 0, 0))
        for n, c in enumerate(cells):
            sheet.alpha_composite(c, (n * FRAME_W, 0))
        sheet.save(out_path, "WEBP", quality=92, method=6)

    # 重读成品 WebP 实测（真值）
    back = Image.open(out_path).convert("RGBA")
    decoded_cells = [back.crop((n * FRAME_W, 0, (n + 1) * FRAME_W, FRAME_H)) for n in range(frames_n)]
    cell_stats = frame_metrics_list(decoded_cells)
    cell_alphas = [np.asarray(c)[..., 3] for c in decoded_cells]
    ratio_m = wsc.sheet_ratio_metrics(still_alpha, cell_alphas, FRAME_W, FRAME_H, foot_bottom=FIGURE_BOTTOM)

    hs = [c["h"] for c in cell_stats]
    bots = [c["bottom"] for c in cell_stats]
    cx_vals = [c["cx"] for c in cell_stats]
    min_x = min(c["bbox"][0] for c in cell_stats)
    max_x_inc = max(c["bbox"][2] - 1 for c in cell_stats)
    qa_hard = {
        "heightSpreadLe4": (max(hs) - min(hs)) <= 4,
        "foot394pm2": all(abs(b - FIGURE_BOTTOM) <= 2 for b in bots),
        "noEdgeTouchMinGe2MaxLe221": all(c["bbox"][0] >= 2 and (c["bbox"][2] - 1) <= 221 for c in cell_stats),
        "topNotFlatCutLe32": all(c["topRowOpaque"] <= 32 for c in cell_stats),
        "noGreenDominant": sum(c["greenDominantPx"] for c in cell_stats) == 0,
        "bodyWidthRatio088to115": ratio_m["widthRatio"] is not None and 0.88 <= ratio_m["widthRatio"] <= 1.15,
        "seamNaturalLe15": (seam / adjacent if adjacent > 0 else 999) <= 1.5,
    }
    qa_hard["pass"] = all(qa_hard.values())

    return {
        "dir": game_dir, "videoKey": source_key, "sourceVideo": str(video),
        "mirroredHorizontally": bool(mirror_source or False),
        "mirrorNote": f"per-frame horizontal mirror of {mirror_source} (frame order preserved)" if mirror_source else None,
        "file": str(out_path.relative_to(ROOT)) if out_path.is_relative_to(ROOT) else str(out_path),
        "bytes": out_path.stat().st_size,
        "frameCount": frames_n, "frameWidth": FRAME_W, "frameHeight": FRAME_H, "sheet": [sheet.width, sheet.height],
        "webpQuality": 92,
        "cycle": {"start": int(start), "lag": int(lag), "sourceFrames": idx, "windowsEvaluated": evaluated},
        "seam": round(seam, 2), "adjacentDiff": round(adjacent, 2), "seamRatio": round(seam / adjacent, 3) if adjacent > 0 else None,
        "greenFrameCount": int(sum(green_ok)), "totalFrames": len(rgbs),
        "meta": meta,
        "measured": {
            "heightMin": min(hs), "heightMax": max(hs), "heightSpread": max(hs) - min(hs),
            "bottomMin": min(bots), "bottomMax": max(bots),
            "widthMin": min(c["w"] for c in cell_stats), "widthMax": max(c["w"] for c in cell_stats),
            "cxMin": min(cx_vals), "cxMax": max(cx_vals), "cxMean": round(float(np.mean(cx_vals)), 2),
            "minX": min_x, "maxXInclusive": max_x_inc,
            "minMargin": min(min(c["marginLeft"], c["marginRight"], c["marginTop"], c["marginBottom"]) for c in cell_stats),
            "topRowOpaqueMax": max(c["topRowOpaque"] for c in cell_stats),
            "maxEdgeGreenP95": max(c["edgeGreenP95"] for c in cell_stats),
            "greenDominantPx": sum(c["greenDominantPx"] for c in cell_stats),
        },
        "proportionMetrics": ratio_m,
        "qaHard": qa_hard,
        "cells": cell_stats,
    }


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--project", type=Path, default=DEFAULT_PROJECT)
    ap.add_argument("--static-dir", type=Path, default=DEFAULT_OUT_DIR)
    ap.add_argument("--out", "--out-dir", dest="out_dir", type=Path, default=DEFAULT_OUT_DIR)
    ap.add_argument("--only", default="")
    ap.add_argument("--mirror-map", default=DEFAULT_MIRROR_MAP, help="如 down_right=down_left,up_right=up_left；传空字符串关闭镜像")
    ap.add_argument("--out-report", type=Path, default=EV / "walk-report.json")
    args = ap.parse_args()

    project = args.project.expanduser().resolve()
    static_dir = args.static_dir.expanduser().resolve()
    out_dir = args.out_dir.expanduser().resolve()
    only = {x.strip() for x in args.only.split(",") if x.strip()}
    mirror_map = parse_kv_map(args.mirror_map)

    report_new: list[dict] = []
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        for game_dir in DIR_MAP:
            if only and game_dir not in only:
                continue
            mirror_from = mirror_map.get(game_dir)
            if mirror_from:
                src = DIR_MAP[mirror_from]
                item = build_direction(game_dir, src, project, static_dir, out_dir, root, mirror_source=mirror_from)
            else:
                item = build_direction(game_dir, DIR_MAP[game_dir], project, static_dir, out_dir, root)
            report_new.append(item)
            print(json.dumps({
                "dir": item["dir"], "videoKey": item["videoKey"], "mirrored": item["mirroredHorizontally"],
                "cycle": item["cycle"], "seamRatio": item["seamRatio"], "measured": item["measured"],
                "widthRatio": item["proportionMetrics"]["widthRatio"], "qaHard": item["qaHard"],
            }, ensure_ascii=False), flush=True)

    args.out_report.parent.mkdir(parents=True, exist_ok=True)
    existing: dict[str, dict] = {}
    if args.out_report.exists() and only:
        existing = {e["dir"]: e for e in json.loads(args.out_report.read_text())}
    for item in report_new:
        existing[item["dir"]] = item
    ordered = [existing[d] for d in DIR_MAP if d in existing]
    args.out_report.write_text(json.dumps(ordered, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    all_pass = all(e.get("qaHard", {}).get("pass") for e in ordered) and len(ordered) == 8
    print(json.dumps({"report": str(args.out_report), "dirs": len(ordered), "allQaHardPass": all_pass}, ensure_ascii=False))


if __name__ == "__main__":
    main()
