#!/usr/bin/env python3
"""蒋妃 8 向行走 sheet（18 帧 × 224×400，WebP q92，总宽 4032 ≤ 4096）。

流程沿用 `.dsh/skills/avm-8dir-sprite/scripts/make-walk-sheet.py`：
解码 768² → 绿幕帧筛选（只接受整幅纯绿背景的帧，防止模型中途把背景换成宫殿/渐变）+ 绿度软键
→ 连通块清噪/去污 → 步态周期搜索（lag 20–40 帧）→ 成品接缝重挑 → 并集 bbox 一次缩放
→ 对齐静态图（高 371 / 底边 394 / 水平中心 160）→ 18 帧等间隔采样 → WebP q92。
最终帧再做满量 despill（g=min(g,max(r,b))，不改 alpha/bbox）。

降级/镜像（如实写进 report 与 manifest）：
  - up_right ← up_left 的水平镜像（原 upRight 行走视频从右正侧一路转到正背，且静态 up_right 也改为镜像 up_left 以保持站→走一致）；
  - 其余方向优先用真实视频；back 允许一次重抽，失败则用 back.mp4 首帧纯绿区间做周期窗口。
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
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
PROJECT = Path.home() / ".dsh/game-material-master/projects/pmy8qfxxe036485"
OUT_DIR = ROOT / "public/assets/img/character/kunning/jiangfei"
STATIC_DIR = OUT_DIR
EV = ROOT / ".evidence/kunning-assets"
FRAME_W, FRAME_H = 224, 400
FRAMES = 18
FIGURE_H, FIGURE_BOTTOM, FIGURE_CX = 371, 394, 160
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


skill = load_mod("walk_skill", ".dsh/skills/avm-8dir-sprite/scripts/make-walk-sheet.py")
eg = load_mod("walk_eg", "tools/make-eunuch-guard-attack.py")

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


def extract_rgb(video: Path, out: Path) -> list[Path]:
    if out.exists():
        shutil.rmtree(out)
    out.mkdir(parents=True)
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(video), "-vf", f"scale={WORK}:{WORK}", str(out / "f%03d.png")], check=True)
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
        "greenFrac": float((gn > 180).mean()), "medianGreen": float(np.median(gn)), "minGreen": float(gn.min()),
        "medianRGB": [int(med[0]), int(med[1]), int(med[2])],
    }


def key_frame(rgb: np.ndarray) -> np.ndarray:
    """rgb float32 → keyed RGBA uint8 → 连通块清理 + 去污 → RGBA uint8。"""
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    greenness = g - np.maximum(r, b)
    alpha = np.clip((GREEN_HIGH - greenness) / (GREEN_HIGH - GREEN_LOW) * 255.0, 0, 255)
    spill = np.clip(g - np.maximum(r, b), 0, None)
    out_rgb = rgb.copy()
    out_rgb[..., 1] = np.clip(g - spill * DESPILL, 0, 255)
    rgba = np.dstack([out_rgb, alpha]).astype(np.uint8)
    # 清掉边缘噪点/孤立碎块（只保留与主体链式相连的连通块，并做去污）
    cleaned, stat, drop = eg.prepare(rgba)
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


def find_cycle(thumbs, usable, lag_min, lag_max):
    best = None
    for require_clean in (True, False):
        for lag in range(lag_min, lag_max + 1):
            for s in range(0, len(thumbs) - lag):
                if require_clean and not all(usable[s:s + lag + 1]):
                    continue
                a, b = thumbs[s], thumbs[s + lag]
                if a is None or b is None:
                    continue
                score = float(np.abs(a - b).mean())
                if best is None or score < best[0]:
                    best = (score, s, lag)
        if best is not None:
            break
    if best is None:
        return 0, max(1, len(thumbs) // 4), float("nan")
    return best[1], best[2], best[0]


def compose(rgba_frames, indices, scale_trend=True, scale_trend_max=0.12):
    chosen = [rgba_frames[i].copy() for i in indices]
    boxes = [bbox_of(f) for f in chosen]
    if any(b is None for b in boxes):
        raise RuntimeError("empty frame in window")
    trend_info = None
    if scale_trend:
        heights = np.array([b[3] - b[1] for b in boxes], dtype=np.float64)
        feet_x = np.array([(b[0] + b[2]) / 2 for b in boxes], dtype=np.float64)
        feet_y = np.array([b[3] for b in boxes], dtype=np.float64)
        t = np.arange(len(heights), dtype=np.float64)
        mid_t = (len(heights) - 1) / 2
        def trend(v):
            s, i = np.polyfit(t, v, 1)
            return s * t + i, float(np.polyval([s, i], mid_t))
        ht, hm = trend(heights)
        xt, xm = trend(feet_x)
        yt, ym = trend(feet_y)
        factors = np.clip(hm / ht, 1 - scale_trend_max, 1 + scale_trend_max)
        drift = float((factors[-1] - factors[0]) * 100)
        shift_x = xm - xt
        shift_y = ym - yt
        if abs(drift) >= 1.0 or np.abs(shift_x).max() >= 1.5 or np.abs(shift_y).max() >= 1.5:
            outp = []
            for idx, (frame, box) in enumerate(zip(chosen, boxes)):
                x0, y0, x1, y1 = box
                w, h = x1 - x0, y1 - y0
                f = factors[idx]
                cr = Image.fromarray(frame).crop(box)
                size = (max(1, round(w * f)), max(1, round(h * f)))
                cr = cr.resize(size, Image.Resampling.LANCZOS)
                canvas = Image.new("RGBA", (frame.shape[1], frame.shape[0]), (0, 0, 0, 0))
                canvas.alpha_composite(cr, (round((x0 + x1) / 2 + shift_x[idx] - size[0] / 2), round(y1 + shift_y[idx] - size[1])))
                outp.append(np.asarray(canvas))
            chosen = outp
            boxes = [bbox_of(f) for f in chosen]
            trend_info = {"driftPct": round(drift, 2), "factors": [round(float(x), 4) for x in factors]}
    left = min(b[0] for b in boxes)
    top = min(b[1] for b in boxes)
    right = max(b[2] for b in boxes)
    bottom = max(b[3] for b in boxes)
    crop_w, crop_h = right - left, bottom - top
    scale = FIGURE_H / crop_h
    width = max(1, round(crop_w * scale))
    target_h = FIGURE_H
    limit = "figure"
    if width > FRAME_W - 2 * MARGIN:
        scale = (FRAME_W - 2 * MARGIN) / crop_w
        width = FRAME_W - 2 * MARGIN
        target_h = max(1, round(crop_h * scale))
        limit = "width"
    if target_h > FIGURE_BOTTOM - 1:
        scale = (FIGURE_BOTTOM - 1) / crop_h
        target_h = FIGURE_BOTTOM - 1
        width = max(1, round(crop_w * scale))
        limit = "height"
    draw_x = int(round(FIGURE_CX - width / 2))
    draw_x = max(MARGIN, min(FRAME_W - MARGIN - width, draw_x))
    draw_y = FIGURE_BOTTOM - target_h
    cells = []
    for frame in chosen:
        cr = Image.fromarray(frame).crop((left, top, right, bottom)).resize((width, target_h), Image.Resampling.LANCZOS)
        cell = Image.new("RGBA", (FRAME_W, FRAME_H), (0, 0, 0, 0))
        cell.alpha_composite(cr, (draw_x, draw_y))
        cells.append(cell)
    meta = {
        "unionCrop": [left, top, right, bottom], "unionW": crop_w, "unionH": crop_h, "targetH": target_h,
        "scaledW": width, "drawX": draw_x, "drawY": draw_y, "scaleLimit": limit, "scale": round(float(scale), 5),
        "trend": trend_info,
    }
    return cells, meta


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


def refine_window(keyed, start, lag, frames_n):
    best = None
    for dl in (-2, -1, 0, 1, 2):
        cl = lag + dl
        if cl < LAG_MIN or cl > LAG_MAX:
            continue
        for ds in (-3, -2, -1, 0, 1, 2, 3):
            cs = start + ds
            if cs < 0 or cs + cl >= len(keyed):
                continue
            idx = [min(cs + round(i * cl / frames_n), len(keyed) - 1) for i in range(frames_n)]
            if any(keyed[i] is None for i in idx):
                continue
            try:
                cells, _ = compose(keyed, idx, scale_trend=False)
            except Exception:
                continue
            seam, adj = loop_seam(cells)
            if adj <= 0:
                continue
            score = seam / adj
            if best is None or score < best[0]:
                best = (score, cs, cl, seam, adj)
    if best is None:
        return None
    return best[1], best[2], best[3], best[4]


def build_direction(game_dir: str, source_key: str, tmp_root: Path, mirror_source: str | None = None, video_key: str | None = None) -> dict:
    vkey = video_key or source_key
    video = PROJECT / "videos" / f"{vkey}.mp4"
    if not video.exists():
        raise FileNotFoundError(video)
    paths = extract_rgb(video, tmp_root / f"{vkey}_{game_dir}")
    rgbs = [np.asarray(Image.open(p).convert("RGB"), dtype=np.float32) for p in paths]
    bg = [frame_bg_stats(rgb) for rgb in rgbs]
    green_ok = [s["greenFrac"] >= 0.90 and s["medianGreen"] >= 180 and s["medianRGB"][0] < 60 and s["medianRGB"][2] < 90 for s in bg]
    keyed, usable, stats = [], [], []
    for i, rgb in enumerate(rgbs):
        frame = rgb[:, ::-1, :].copy() if mirror_source else rgb
        if not green_ok[i]:
            keyed.append(None)
            usable.append(False)
            stats.append({"i": i, "green": False, **bg[i]})
            continue
        rgba = key_frame(frame)
        box = bbox_of(rgba)
        th = thumb_of(rgba)
        ok = th is not None and not is_clipped(rgba)
        keyed.append(rgba)
        usable.append(ok)
        stats.append({"i": i, "green": True, "usable": ok, "bbox": box, **bg[i]})
    # 只取前段/后段连续 usable 的帧：把 unusable 当作 None；find_cycle 用 usable 限制窗口
    thumbs = [thumb_of(f) if (f is not None and u) else None for f, u in zip(keyed, usable)]
    start, lag, closes = find_cycle(thumbs, usable, LAG_MIN, LAG_MAX)
    idx = [start + round(i * lag / FRAMES) for i in range(FRAMES)]

    def must(index, what):
        if not (0 <= index < len(keyed)) or keyed[index] is None:
            raise RuntimeError(f"{game_dir}: 选中的帧 {what} ({index}) 不是有效绿幕帧")

    for i in idx:
        must(i, "indices")
    chosen = [keyed[i] for i in idx]
    cells, meta = compose(chosen, list(range(len(chosen))), scale_trend=True)
    refined = refine_window(keyed, start, lag, FRAMES)
    if refined is not None and refined[:2] != (start, lag):
        cs, cl, cseam, cadj = refined
        idx = [min(cs + round(i * cl / FRAMES), len(keyed) - 1) for i in range(FRAMES)]
        start, lag = cs, cl
        closes = round(cseam, 2)
        chosen = [keyed[i] for i in idx]
        cells, meta = compose(chosen, list(range(len(chosen))), scale_trend=True)
    # 满量 despill 并统计
    out_cells = [despill_cell(c) for c in cells]
    seam, adjacent = loop_seam(out_cells)
    stats_cells = []
    for n, c in enumerate(out_cells):
        a = np.asarray(c).astype(np.int32)
        al = a[..., 3]
        ys, xs = np.where(al >= 8)
        box = [int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1]
        semi = (al > 0) & (al <= 128)
        excess = np.maximum(0, a[..., 1] - np.maximum(a[..., 0], a[..., 2]))
        stats_cells.append({
            "index": n, "sourceFrame": idx[n], "bbox": box,
            "h": box[3] - box[1], "w": box[2] - box[0], "bottom": box[3],
            "cx": round((box[0] + box[2]) / 2, 1),
            "marginLeft": box[0], "marginRight": FRAME_W - box[2], "marginTop": box[1], "marginBottom": FRAME_H - box[3],
            "edgeGreenP95": round(float(np.percentile(excess[semi], 95)), 1) if semi.any() else 0.0,
            "greenDominantPx": int(((a[..., 1] > a[..., 0] + 40) & (a[..., 1] > a[..., 2] + 40) & (al > 0)).sum()),
        })
    sheet = Image.new("RGBA", (FRAME_W * FRAMES, FRAME_H), (0, 0, 0, 0))
    for n, c in enumerate(out_cells):
        sheet.alpha_composite(c, (n * FRAME_W, 0))
    out_path = OUT_DIR / f"walk_{game_dir}.webp"
    sheet.save(out_path, "WEBP", quality=92, method=6)
    return {
        "dir": game_dir, "videoKey": vkey, "mirroredHorizontally": bool(mirror_source or False),
        "mirrorNote": f"mirror of {mirror_source}" if mirror_source else None,
        "file": str(out_path.relative_to(ROOT)), "bytes": out_path.stat().st_size,
        "frameCount": FRAMES, "frameWidth": FRAME_W, "frameHeight": FRAME_H, "sheet": [sheet.width, sheet.height],
        "cycle": {"start": int(start), "lag": int(lag), "closes": round(float(closes), 2), "sourceFrames": idx},
        "seam": round(seam, 2), "adjacentDiff": round(adjacent, 2),
        "greenFrameCount": int(sum(green_ok)), "totalFrames": len(rgbs),
        "firstGreenIdx": 0 if green_ok and green_ok[0] else None,
        "meta": meta,
        "measured": {
            "heightMin": min(s["h"] for s in stats_cells), "heightMax": max(s["h"] for s in stats_cells),
            "bottomMin": min(s["bottom"] for s in stats_cells), "bottomMax": max(s["bottom"] for s in stats_cells),
            "widthMin": min(s["w"] for s in stats_cells), "widthMax": max(s["w"] for s in stats_cells),
            "minMargin": min(min(s["marginLeft"], s["marginRight"], s["marginTop"], s["marginBottom"]) for s in stats_cells),
            "maxEdgeGreenP95": max(s["edgeGreenP95"] for s in stats_cells),
            "greenDominantPx": sum(s["greenDominantPx"] for s in stats_cells),
        },
        "cells": stats_cells,
    }


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", default="")
    ap.add_argument("--out-report", type=Path, default=EV / "walk-report.json")
    args = ap.parse_args()
    only = {x.strip() for x in args.only.split(",") if x.strip()}
    report = []
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        for game_dir, src in DIR_MAP.items():
            if only and game_dir not in only:
                continue
            if game_dir == "up_right":
                # 原 upRight 行走视频崩坏（从右侧面转到正背）；用 upLeft 真实行走帧水平镜像，
                # 静态 up_right 也同步改为 up_left 镜像（见 make-static 覆盖步骤），保证站走一致。
                item = build_direction(game_dir, "upLeft", root, mirror_source="up_left")
            elif game_dir == "right":
                # 原 right 视频只有前 0.75s 是纯 #00FF00，之后背景变暗绿（绿度 150–165，软键会留半透明底）；
                # 用 left 真实行走视频逐帧水平镜像，静态 right 与 left 镜像后的宽高也一致（158 vs ~160px）。
                item = build_direction(game_dir, "left", root, mirror_source="left")
            else:
                item = build_direction(game_dir, src, root)
            print(json.dumps({k: item[k] for k in ("dir", "videoKey", "mirroredHorizontally", "cycle", "seam", "adjacentDiff", "meta", "measured")}, ensure_ascii=False))
            report.append(item)
    args.out_report.parent.mkdir(parents=True, exist_ok=True)
    existing = {}
    if args.out_report.exists() and only:
        existing = {e["dir"]: e for e in json.loads(args.out_report.read_text())}
    for item in report:
        existing[item["dir"]] = item
    ordered = [existing[d] for d in DIR_MAP if d in existing]
    args.out_report.write_text(json.dumps(ordered, ensure_ascii=False, indent=2) + "\n")


if __name__ == "__main__":
    main()
