#!/usr/bin/env python3
"""蒋妃 8 向行走 sheet 质量自检（可复跑）。

检查两件事：
1. 基础硬指标：18 帧 × 224×400 / 总宽 4032、帧高稳定、底边 394±2、无贴边、无绿边（绿度 despill）、
   循环接缝 ≤ 普通相邻帧差、与静态图朝向符号一致（头部皮肤重心 skinCx）。
2. 「摇头晃脑」量化：每帧量头部（人物上 36% 带）水平重心、头顶高度、头部相对躯干重心、躯干中轴倾角，
   以及下肢带（下 30%）轮廓运动量作为「确实在走路」的证据；与旧版对照输出降幅。

用法：
  python3 tools/kunning-assets/check_jiangfei_walk.py \
    --sheets-dir public/assets/img/character/kunning/jiangfei \
    --before-dir .evidence/jiangfei-walk/before \
    --static-dir public/assets/img/character/kunning/jiangfei \
    --json-out .evidence/jiangfei-walk/walk-quality-report.json
"""
from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
FRAME_W, FRAME_H, FRAMES = 224, 400, 18
FIGURE_H, FIGURE_BOTTOM = 371, 394
DIRS = ["down", "down_left", "down_right", "left", "right", "up", "up_left", "up_right"]


def load_cells(path: Path) -> list[np.ndarray]:
    im = Image.open(path).convert("RGBA")
    if im.size != (FRAME_W * FRAMES, FRAME_H):
        raise ValueError(f"{path}: sheet 尺寸 {im.size} != {(FRAME_W * FRAMES, FRAME_H)}")
    return [np.asarray(im.crop((i * FRAME_W, 0, (i + 1) * FRAME_W, FRAME_H))) for i in range(FRAMES)]


def centerline_lean(mask: np.ndarray) -> tuple[float, float]:
    """中轴倾角（度）与平均 x：逐行前景重心对 y 做线性拟合。"""
    ys, xs = np.where(mask)
    if len(xs) < 10:
        return 0.0, 0.0
    y0, y1 = int(ys.min()), int(ys.max()) + 1
    xs_mean: list[float] = []
    ys_c: list[int] = []
    for r in range(y0, y1):
        rowx = np.where(mask[r])[0]
        if len(rowx) >= 3:
            xs_mean.append(float(rowx.mean()))
            ys_c.append(r)
    if len(xs_mean) < 5:
        return 0.0, float(xs.mean())
    slope = float(np.polyfit(ys_c, xs_mean, 1)[0])
    return float(np.degrees(np.arctan(slope))), float(np.mean(xs_mean))


def cell_metrics(cell: np.ndarray) -> dict:
    a = cell[..., 3]
    mask = a > 60
    ys, xs = np.where(mask)
    if len(xs) < 100:
        raise ValueError("空帧")
    top, bot = int(ys.min()), int(ys.max()) + 1
    h = bot - top
    # 头部带：人物上 36%（Q 版三头身头约占 36–40%）
    h_end = top + int(round(0.36 * h))
    hmask = np.zeros_like(mask)
    hmask[top:h_end] = mask[top:h_end]
    hy, hx = np.where(hmask)
    head_cx = float(hx.mean()) if len(hx) else 0.0
    # 躯干带：36%–66%
    t0, t1 = top + int(round(0.36 * h)), top + int(round(0.66 * h))
    tmask = np.zeros_like(mask)
    tmask[t0:t1] = mask[t0:t1]
    lean, torso_cx = centerline_lean(tmask)
    # 下肢带：下 30%（脚/裙摆步态）
    l0 = top + int(round(0.70 * h))
    lmask = mask[l0:bot]
    ly, lx = np.where(lmask)
    lower_area = int(lmask.sum())
    lower_width = int(lx.max() - lx.min() + 1) if len(lx) else 0
    lower_canon = (
        np.asarray(Image.fromarray((lmask * 255).astype(np.uint8)).resize((56, 100), Image.Resampling.BILINEAR), dtype=np.float32)
        / 255.0
    )
    # 绿边 / 绿主导
    arr = cell.astype(np.int32)
    al = arr[..., 3]
    semi = (al > 0) & (al <= 128)
    excess = np.maximum(0, arr[..., 1] - np.maximum(arr[..., 0], arr[..., 2]))
    edge_green_p95 = float(np.percentile(excess[semi], 95)) if semi.any() else 0.0
    green_dom = int(((arr[..., 1] > arr[..., 0] + 40) & (arr[..., 1] > arr[..., 2] + 40) & (al > 0)).sum())
    # 头顶最上面一行（alpha>60）不透明像素数：正常圆头顶发冠约 8–27px（站立图 9–16px）；水平裁切时会变成一条平边（≥45px）。
    top_row_opaque = int((al[top] > 60).sum())
    return {
        "bbox": [int(xs.min()), top, int(xs.max()) + 1, bot],
        "h": h,
        "w": int(xs.max() - xs.min() + 1),
        "bottom": bot,
        "headCx": head_cx,
        "headTop": top,
        "torsoCx": torso_cx,
        "headRelX": head_cx - torso_cx,
        "leanDeg": lean,
        "lowerArea": lower_area,
        "lowerWidth": lower_width,
        "lowerCanon": lower_canon,
        "edgeGreenP95": edge_green_p95,
        "greenDominantPx": green_dom,
        "topRowOpaque": top_row_opaque,
    }


def skin_cx(im: Image.Image) -> float | None:
    a = np.asarray(im.convert("RGBA")).astype(int)
    al = a[..., 3]
    ys, xs = np.where(al > 60)
    if len(xs) == 0:
        return None
    top, bot = int(ys.min()), int(ys.max()) + 1
    band = np.zeros_like(al, dtype=bool)
    band[top:top + int(0.42 * (bot - top)), :] = True
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    skin = (al > 128) & band & (r > g + 8) & (g > b + 4) & (r > 110) & (r < 250)
    sy, sx = np.where(skin)
    if len(sx) < 10:
        return None
    cx = (xs.min() + xs.max()) / 2.0
    w = xs.max() - xs.min() + 1
    return float((sx.mean() - cx) / w)


def loop_seam(cells: list[Image.Image]) -> tuple[float, float]:
    grays = [
        np.asarray(c.convert("L").filter(ImageFilter.GaussianBlur(1.5)).resize((80, 200), Image.Resampling.LANCZOS), dtype=np.float32)
        for c in cells
    ]
    diffs = [float(np.abs(grays[i + 1] - grays[i]).mean()) for i in range(len(grays) - 1)]
    seam = float(np.abs(grays[0] - grays[-1]).mean())
    return seam, (float(np.mean(diffs)) if diffs else 0.0)


def analyze_sheet(path: Path, static_path: Path | None = None) -> dict:
    cells = load_cells(path)
    ms = [cell_metrics(c) for c in cells]
    lines = [m["lowerCanon"] for m in ms]
    diffs = [float(np.abs(lines[(i + 1) % len(lines)] - lines[i]).mean()) for i in range(len(lines))]
    lower_motion = float(np.mean(diffs[:-1]))
    lower_seam = float(diffs[-1])

    hcx = [m["headCx"] for m in ms]
    htop = [m["headTop"] for m in ms]
    hrel = [m["headRelX"] for m in ms]
    lean = [m["leanDeg"] for m in ms]
    hs = [m["h"] for m in ms]
    bots = [m["bottom"] for m in ms]
    min_margin = min(min(m["bbox"][0], FRAME_W - m["bbox"][2], m["bbox"][1], FRAME_H - m["bbox"][3]) for m in ms)

    rgb_cells = [Image.fromarray(c, "RGBA") for c in cells]
    seam, adjacent = loop_seam(rgb_cells)

    a = np.asarray(Image.open(path).convert("RGBA")).astype(int)
    semi = (a[..., 3] > 0) & (a[..., 3] <= 128)
    excess = np.maximum(0, a[..., 1] - np.maximum(a[..., 0], a[..., 2]))
    sheet_edge_green_p95 = float(np.percentile(excess[semi], 95)) if semi.any() else 0.0
    green_dom = sum(m["greenDominantPx"] for m in ms)
    top_row_opaque_max = max(m["topRowOpaque"] for m in ms)

    st_skin = skin_cx(Image.open(static_path)) if static_path and static_path.exists() else None
    new_skin_vals = [skin_cx(Image.fromarray(c, "RGBA")) for c in cells]
    new_skin_vals = [v for v in new_skin_vals if v is not None]
    new_skin = float(np.mean(new_skin_vals)) if new_skin_vals else None

    qa = {
        "sheetSize4032x400": True,
        "frameCount18x224x400": len(cells) == FRAMES,
        "heightSpreadLe4": (max(hs) - min(hs)) <= 4,
        "foot394pm2": all(abs(b - FIGURE_BOTTOM) <= 2 for b in bots),
        "noEdgeTouchGe2": all(m["bbox"][0] >= 2 and m["bbox"][2] - 1 <= FRAME_W - 3 for m in ms),
        "topNotFlatCutLe32": top_row_opaque_max <= 32,
        "noGreenDominant": green_dom == 0 and sheet_edge_green_p95 <= 25.0,
        "seamLeAdjacent": seam <= adjacent,
        "skinCxSignMatchesStatic": True,
    }
    if st_skin is not None and new_skin is not None:
        if abs(st_skin) > 0.03:
            qa["skinCxSignMatchesStatic"] = (st_skin * new_skin) > 0 and abs(new_skin) <= 0.15
        else:
            qa["skinCxSignMatchesStatic"] = abs(new_skin) <= 0.09
    qa["pass"] = all(qa.values())

    return {
        "file": str(path),
        "bytes": path.stat().st_size,
        "sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
        "frameCount": len(cells), "frameWidth": FRAME_W, "frameHeight": FRAME_H,
        "seam": round(seam, 3), "adjacentDiff": round(adjacent, 3),
        "seamRatio": round(seam / adjacent, 3) if adjacent > 0 else None,
        "skinCx": round(new_skin, 3) if new_skin is not None else None,
        "staticSkinCx": round(st_skin, 3) if st_skin is not None else None,
        "headCxRange": round(max(hcx) - min(hcx), 2),
        "headCxStd": round(float(np.std(hcx)), 2),
        "headTopRange": int(max(htop) - min(htop)),
        "headTopStd": round(float(np.std(htop)), 2),
        "headRelRange": round(max(hrel) - min(hrel), 2),
        "headRelStd": round(float(np.std(hrel)), 2),
        "upperLeanRange": round(max(lean) - min(lean), 2),
        "upperLeanStd": round(float(np.std(lean)), 2),
        "lowerAreaRange": int(max(m["lowerArea"] for m in ms) - min(m["lowerArea"] for m in ms)),
        "lowerWidthRange": int(max(m["lowerWidth"] for m in ms) - min(m["lowerWidth"] for m in ms)),
        "lowerMotion": round(lower_motion, 4),
        "lowerSeam": round(lower_seam, 4),
        "heightMin": min(hs), "heightMax": max(hs), "heightSpread": max(hs) - min(hs),
        "bottomMin": min(bots), "bottomMax": max(bots),
        "widthMin": min(m["w"] for m in ms), "widthMax": max(m["w"] for m in ms),
        "minMargin": int(min_margin),
        "topRowOpaqueMax": int(top_row_opaque_max),
        "edgeGreenP95": round(sheet_edge_green_p95, 2),
        "greenDominantPx": green_dom,
        "qa": qa,
    }


def pct(before: float, after: float) -> float | None:
    if before == 0:
        return None
    return round((after - before) / before * 100.0, 1)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--sheets-dir", type=Path, default=ROOT / "public/assets/img/character/kunning/jiangfei")
    ap.add_argument("--before-dir", type=Path, default=None, help="旧版 walk_*.webp 目录（用于前后量化对比）")
    ap.add_argument("--static-dir", type=Path, default=ROOT / "public/assets/img/character/kunning/jiangfei")
    ap.add_argument("--json-out", type=Path, default=None)
    ap.add_argument("--only", default="")
    args = ap.parse_args()
    only = {x.strip() for x in args.only.split(",") if x.strip()}

    rows: list[dict] = []
    all_pass = True
    for d in DIRS:
        if only and d not in only:
            continue
        new = analyze_sheet(args.sheets_dir / f"walk_{d}.webp", args.static_dir / f"jiangfei_{d}.png")
        row: dict = {"dir": d, "new": new}
        if args.before_dir is not None and (args.before_dir / f"walk_{d}.webp").exists():
            old = analyze_sheet(args.before_dir / f"walk_{d}.webp", args.static_dir / f"jiangfei_{d}.png")
            row["before"] = old
            row["changePct"] = {
                "headCxRange": pct(old["headCxRange"], new["headCxRange"]),
                "headCxStd": pct(old["headCxStd"], new["headCxStd"]),
                "headTopRange": pct(old["headTopRange"], new["headTopRange"]),
                "headRelRange": pct(old["headRelRange"], new["headRelRange"]),
                "headRelStd": pct(old["headRelStd"], new["headRelStd"]),
                "upperLeanRange": pct(old["upperLeanRange"], new["upperLeanRange"]),
                "lowerMotion": pct(old["lowerMotion"], new["lowerMotion"]),
            }
            # 摇头改善 + 仍在走路：头部横向摆动极差/标准差至少降 40%，头顶起伏 ≤3px，下肢运动量 ≥ 旧版 75%，有下肢轮廓变化
            gait_ok = new["lowerMotion"] >= old["lowerMotion"] * 0.75 and new["lowerAreaRange"] >= 500
            sway_ok = (
                new["headCxRange"] <= old["headCxRange"] * 0.6
                and new["headCxStd"] <= old["headCxStd"] * 0.6
                and new["headTopRange"] <= 3
                and new["headTopRange"] <= max(old["headTopRange"], 3)
            )
            row["swayImproved"] = bool(sway_ok)
            row["gaitPreserved"] = bool(gait_ok)
        all_pass = all_pass and new["qa"]["pass"] and row.get("swayImproved", True) and row.get("gaitPreserved", True)
        rows.append(row)
        print(json.dumps({
            "dir": d, "qaPass": new["qa"]["pass"],
            "headCxRange": [row.get("before", {}).get("headCxRange"), new["headCxRange"]],
            "headCxStd": [row.get("before", {}).get("headCxStd"), new["headCxStd"]],
            "headTopRange": [row.get("before", {}).get("headTopRange"), new["headTopRange"]],
            "upperLeanRange": [row.get("before", {}).get("upperLeanRange"), new["upperLeanRange"]],
            "lowerMotion": [row.get("before", {}).get("lowerMotion"), new["lowerMotion"]],
            "seamRatio": new["seamRatio"],
            "swayImproved": row.get("swayImproved"), "gaitPreserved": row.get("gaitPreserved"),
        }, ensure_ascii=False))

    out = {"schema": "avm-jiangfei-walk-quality-v1", "allPass": bool(all_pass), "dirs": rows}
    if args.json_out:
        args.json_out.parent.mkdir(parents=True, exist_ok=True)
        args.json_out.write_text(json.dumps(out, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"json": str(args.json_out) if args.json_out else None, "allPass": bool(all_pass)}))
    raise SystemExit(0 if all_pass else 1)


if __name__ == "__main__":
    main()
