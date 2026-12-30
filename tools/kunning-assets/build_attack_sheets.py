#!/usr/bin/env python3
"""蒋妃战斗技能/施法帧条：AI sequence 12 帧 → 12×340×400 WebP q92（总宽 4080 ≤ 4096）。

2026-12-30 正常比例重制参数化版（gen-jiangfei）：
- `--job-fengxiu` / `--job-yizhi` / `--out-dir` / `--report-dir` / `--raw-dir` 全部 CLI 可传，不写死旧 jobId 与旧输出目录；
- 文件名严格 `attack_fengxiu.webp` 与 `cast_yizhi.webp`（绝不产出 attack_yizhi.webp）；
- 放置：复用 `mpg.place_sheet`（eg.prepare 连通块去噪 + 全片一个缩放系数 + 不横裁 + 满量 despill，`FRAME_MARGIN=2`）；
- 若并集撑大导致首帧站立高不是 371，按实测首帧高计算运行时补偿 `scale = round(371 / firstFrameHeight, 5)` 写进报告
  （`BattleActor.playStrike` 用 `baseScale * (strip.scale ?? 1)` 播放，`originX` 取首帧内容中心 / 帧宽）；
- hitFrame 可用 `--hit-fengxiu` / `--hit-yizhi` 指定（先出联络板看动作峰值再定）。
"""
from __future__ import annotations

import argparse
import importlib.util
import json
import shutil
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
SEQ_ROOT = Path.home() / ".dsh/game-material-master/sequence-jobs"
FRAME_W, FRAME_H, FRAME_COUNT = 340, 400, 12
FIGURE_H, FIGURE_BOTTOM = 371, 394


def load_mod(name: str, rel: str):
    spec = importlib.util.spec_from_file_location(name, ROOT / rel)
    mod = importlib.util.module_from_spec(spec)
    assert spec and spec.loader
    sys.modules[name] = mod
    spec.loader.exec_module(mod)
    return mod


mpg = load_mod("kunning_attack_mpg", "tools/make-miner-patrol-guard.py")


def measure_cells_from_webp(out: Path) -> list[dict]:
    back = np.asarray(Image.open(out).convert("RGBA")).astype(np.int32)
    assert back.shape == (FRAME_H, FRAME_W * FRAME_COUNT, 4), back.shape
    cell_stats = []
    for i in range(FRAME_COUNT):
        a = back[:, i * FRAME_W:(i + 1) * FRAME_W]
        al = a[..., 3]
        ys, xs = np.where(al > 60)
        box = [int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1]
        ys8, xs8 = np.where(al >= 8)
        box8 = [int(xs8.min()), int(ys8.min()), int(xs8.max()) + 1, int(ys8.max()) + 1]
        semi = (al > 0) & (al <= 128)
        excess = np.maximum(0, a[..., 1] - np.maximum(a[..., 0], a[..., 2]))
        edge = np.concatenate([al[:2, :].ravel(), al[-2:, :].ravel(), al[:, :2].ravel(), al[:, -2:].ravel()])
        cell_stats.append({
            "index": i, "bbox": box, "bboxAlpha8": box8,
            "h": box[3] - box[1], "w": box[2] - box[0], "bottom": box[3], "bottomAlpha8": box8[3],
            "cx": round((box[0] + box[2]) / 2, 1),
            "marginLeft": box[0], "marginRight": FRAME_W - box[2], "marginTop": box[1], "marginBottom": FRAME_H - box[3],
            "touchEdges": [e for e, v in (("left", box[0] <= 1), ("right", box[2] >= FRAME_W - 1), ("top", box[1] <= 1), ("bottom", box[3] >= FRAME_H - 1)) if v],
            "edgeGreenP95": round(float(np.percentile(excess[semi], 95)), 1) if semi.any() else 0.0,
            "greenDominantPx": int(((a[..., 1] > a[..., 0] + 40) & (a[..., 1] > a[..., 2] + 40) & (al > 0)).sum()),
            "borderAlphaMax": int(edge.max()),
        })
    return cell_stats


def build_from_job(spec: dict, out_dir: Path, report_dir: Path, raw_dir: Path) -> dict:
    job_dir = SEQ_ROOT / spec["jobId"]
    frames = sorted((job_dir / "frames").glob("f*.png"))[:FRAME_COUNT]
    if len(frames) != FRAME_COUNT:
        raise SystemExit(f"{spec['name']}: 期望 {FRAME_COUNT} 帧，实际 {len(frames)}（{job_dir}/frames）")

    raw_sub = raw_dir / spec["name"]
    if raw_sub.exists():
        shutil.rmtree(raw_sub)
    (raw_sub / "frames").mkdir(parents=True)
    for f in frames:
        shutil.copy(f, raw_sub / "frames" / f.name)
    vid = job_dir / "videos/output.mp4"
    if vid.exists():
        shutil.copy(vid, raw_sub / "video.mp4")

    mpg.FRAME_MARGIN = 2
    cells, placement, stats = mpg.place_sheet(frames, FRAME_W)
    sheet = Image.new("RGBA", (FRAME_W * len(cells), FRAME_H), (0, 0, 0, 0))
    for i, cell in enumerate(cells):
        sheet.alpha_composite(cell, (i * FRAME_W, 0))
    out_dir.mkdir(parents=True, exist_ok=True)
    out = out_dir / f"{spec['name']}.webp"
    sheet.save(out, "WEBP", quality=92, method=6)

    cell_stats = measure_cells_from_webp(out)
    first_h = cell_stats[0]["h"]
    scale_comp = round(FIGURE_H / first_h, 5) if first_h else 1.0
    if abs(scale_comp - 1.0) < 0.005:
        scale_comp = 1.0

    report = {
        **spec,
        "file": str(out.relative_to(ROOT)) if out.is_relative_to(ROOT) else str(out),
        "outputPath": str(out.resolve()),
        "bytes": out.stat().st_size,
        "frameCount": FRAME_COUNT, "frameWidth": FRAME_W, "frameHeight": FRAME_H,
        "frameMs": mpg.FRAME_MS, "sheet": [sheet.width, sheet.height],
        "originX": placement["originX"],
        "originXMirrored": placement["originXMirrored"],
        "bodyCenterX": placement["firstFrameBodyCenterX"],
        "scale": scale_comp,
        "placement": placement,
        "rawArchive": str(raw_sub.relative_to(ROOT)) if raw_sub.is_relative_to(ROOT) else str(raw_sub),
        "measured": {
            "firstFrameHeight": cell_stats[0]["h"],
            "firstFrameHeightAlpha8": cell_stats[0]["bboxAlpha8"][3] - cell_stats[0]["bboxAlpha8"][1],
            "firstFrameBottom": cell_stats[0]["bottom"],
            "firstFrameBottomAlpha8": cell_stats[0]["bottomAlpha8"],
            "compensatedFirstFrameHeight": round(first_h * scale_comp, 2),
            "figureHMin": min(c["h"] for c in cell_stats), "figureHMax": max(c["h"] for c in cell_stats),
            "bottomMin": min(c["bottom"] for c in cell_stats), "bottomMax": max(c["bottom"] for c in cell_stats),
            "widthMin": min(c["w"] for c in cell_stats), "widthMax": max(c["w"] for c in cell_stats),
            "minMargin": min(min(c["marginLeft"], c["marginRight"], c["marginTop"], c["marginBottom"]) for c in cell_stats),
            "touchEdges": sorted({e for c in cell_stats for e in c["touchEdges"]}),
            "maxEdgeGreenP95": max(c["edgeGreenP95"] for c in cell_stats),
            "greenDominantPx": sum(c["greenDominantPx"] for c in cell_stats),
            "borderAlphaMax": max(c["borderAlphaMax"] for c in cell_stats),
        },
        "cells": cell_stats,
    }
    report_dir.mkdir(parents=True, exist_ok=True)
    (report_dir / f"{spec['name']}-report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return report


def make_contact(reports: list[dict], out: Path) -> None:
    # 缩略到每格 170×200 以便一整张看清 24 格
    tw, th = 170, 200
    pad, label_h, gap, head_h = 12, 30, 16, 34
    cols = FRAME_COUNT
    w = pad * 2 + tw * cols
    row_h = label_h + th + gap
    h = pad * 2 + head_h + row_h * len(reports)
    board = Image.new("RGBA", (w, h), (20, 22, 30, 255))
    d = ImageDraw.Draw(board)
    d.text((pad, 10), f"Jiangfei attacks · {FRAME_COUNT}f × 340×400 (shown 170×200) · green line=bottom394 · blue line=originX · ★=hitFrame", fill=(220, 224, 236, 255))
    for row, rep in enumerate(reports):
        sheet = Image.open(rep["outputPath"]).convert("RGBA")
        y0 = pad + head_h + row * row_h
        m = rep["measured"]
        d.text(
            (pad + 2, y0 + 4),
            f"{rep['name']} ({rep['label']}) job={rep['jobId']} · firstH={m['firstFrameHeight']} bot={m['firstFrameBottom']} · h {m['figureHMin']}-{m['figureHMax']} · bot {m['bottomMin']}-{m['bottomMax']} · scale={rep['scale']} originX={rep['originX']} · hit=f{rep['hitFrame']:02d} · limit={rep['placement']['scaleLimit']} · minMargin={m['minMargin']} greenPx={m['greenDominantPx']}",
            fill=(240, 220, 140, 255),
        )
        fy = y0 + label_h
        ox = int(round(rep["originX"] * tw))
        for i in range(cols):
            cell = sheet.crop((i * FRAME_W, 0, (i + 1) * FRAME_W, FRAME_H)).resize((tw, th), Image.LANCZOS)
            x = pad + i * tw
            card = Image.new("RGBA", (tw, th), (44, 47, 60, 255))
            card.alpha_composite(cell, (0, 0))
            board.alpha_composite(card, (x, fy))
            d.rectangle((x, fy, x + tw - 1, fy + th - 1), outline=(70, 76, 96, 255))
            d.line((x, fy + int(394 * th / FRAME_H), x + tw - 1, fy + int(394 * th / FRAME_H)), fill=(86, 220, 140, 255))
            d.line((x + ox, fy, x + ox, fy + th), fill=(86, 150, 240, 200))
            color = (255, 220, 90, 255) if i == rep["hitFrame"] else (200, 205, 220, 255)
            d.text((x + 4, fy + 3), f"f{i:02d}" + (" ★" if i == rep["hitFrame"] else ""), fill=color)
    out.parent.mkdir(parents=True, exist_ok=True)
    board.convert("RGB").save(out, "PNG", optimize=True)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--job-fengxiu", default="")
    ap.add_argument("--job-yizhi", default="")
    ap.add_argument("--hit-fengxiu", type=int, default=3)
    ap.add_argument("--hit-yizhi", type=int, default=4)
    ap.add_argument("--out-dir", type=Path, default=ROOT / "public/assets/img/character/kunning/jiangfei")
    ap.add_argument("--report-dir", type=Path, default=ROOT / ".evidence/kunning-assets")
    ap.add_argument("--raw-dir", type=Path, default=ROOT / "assets-src/kunning/jiangfei/raw")
    ap.add_argument("--no-raw-copy", action="store_true", help="不在 assets-src 归档 mp4（正常比例源只保留 jiangfei-normal）")
    args = ap.parse_args()

    specs = []
    if args.job_fengxiu:
        specs.append({
            "name": "attack_fengxiu", "label": "凤袖斥退", "jobId": args.job_fengxiu, "hitFrame": args.hit_fengxiu,
            "promptTitle": "左侧身窄袖斥退（凤袖斥退）",
            "key": "img.char.battle.jiangfei_attack_fengxiu",
        })
    if args.job_yizhi:
        specs.append({
            "name": "cast_yizhi", "label": "爱妃懿旨", "jobId": args.job_yizhi, "hitFrame": args.hit_yizhi,
            "promptTitle": "左侧身抬手施令（爱妃懿旨）",
            "key": "img.char.battle.jiangfei_cast_yizhi",
        })
    raw_target = Path("/tmp/jiangfei-attack-raw") if args.no_raw_copy else args.raw_dir
    reports = [build_from_job(s, args.out_dir.resolve(), args.report_dir.resolve(), raw_target.resolve()) for s in specs]
    if reports:
        make_contact(reports, args.report_dir.resolve() / "attack-contact.png")
    for r in reports:
        print(json.dumps({k: r[k] for k in ("name", "jobId", "frameCount", "frameWidth", "frameHeight", "frameMs", "hitFrame", "originX", "scale", "bytes")} | {"measured": r["measured"], "limit": r["placement"]["scaleLimit"]}, ensure_ascii=False), flush=True)


if __name__ == "__main__":
    main()
