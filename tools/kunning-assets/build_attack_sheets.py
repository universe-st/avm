#!/usr/bin/env python3
"""蒋妃战斗帧条：AI 动作序列 12 帧 → 并集单缩放 → 12×340×400 WebP q92（总宽 4080 ≤ 4096）。

复用 `tools/make-miner-patrol-guard.py` 的 `place_sheet()`（eg.prepare 连通块去噪 + 并集缩放 + 满量 despill），
只替换技能表、输出文件名、hitFrame 与来源帧目录（sequence-jobs/<id>/frames）。
"""
from __future__ import annotations

import importlib.util
import json
import shutil
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
EV = ROOT / ".evidence/kunning-assets"
OUT_DIR = ROOT / "public/assets/img/character/kunning/jiangfei"
RAW_DIR = ROOT / "assets-src/kunning/jiangfei/raw"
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
kit = mpg.kit

SPECS = [
    {
        "name": "attack_fengxiu",
        "label": "凤袖斥退",
        "jobId": "smy8qqvk35266d5",
        "hitFrame": 3,
        "promptTitle": "左侧身挥袖（凤袖斥退）",
        "note": "首帧站立 plate 高约 780（1080×1440 绿幕），AI 12 帧：起手蓄势 → 向左侧扇袖 → 粉金袖风弧光/海棠花瓣 → 收势回站。hitFrame=3 为袖风弧光最盛帧。",
    },
]
YIZHI_SPEC = {
    "name": "cast_yizhi",
    "label": "爱妃懿旨",
    "jobId": "smy8qqvkadac8e6",
    "hitFrame": 4,
    "promptTitle": "左侧身抬袖施法（爱妃懿旨）",
    "note": (
        "AI 12 帧 v1（smy8qqvkadac8e6）：叠袖凝神 → 双袖上抬 → 暖金/淡粉细光弧环绕 + 金粉飘升 → 光弧消散回站；整幅纯绿幕干净可用。"
        "但原光环半径过大（并集 790×853），若按并集单缩放首帧仅 252px 高、底边 362，违反首帧站立基准；重抽 v2（smy8r36obcd1383，收小光效）时模型把背景画成宫殿（仅 f11 为绿幕）而弃用，留存 raw/attack_yizhi_v1 与 raw/attack_yizhi_v2_rejected。"
        "最终后处理：角色层按固定基准单缩放（首帧站立 588px → 371px，脚底 394，中心 170），外层光环用椭圆羽化窗（内 0.88 不受影响 → 外 0.965 透明）柔化收束成角色周身光晕并保证四周 ≥2px 透明边；hitFrame=4 为光弧最亮帧。"
    ),
}
YIZHI_RAW = RAW_DIR / "attack_yizhi_v1"


def build(spec: dict) -> dict:
    job_dir = SEQ_ROOT / spec["jobId"]
    frames = sorted((job_dir / "frames").glob("f*.png"))[:FRAME_COUNT]
    if len(frames) != FRAME_COUNT:
        raise SystemExit(f"{spec['name']}: 期望 {FRAME_COUNT} 帧，实际 {len(frames)}")
    # 留档原始帧与视频（assets-src，不入 public）
    raw_sub = RAW_DIR / spec["name"]
    if raw_sub.exists():
        shutil.rmtree(raw_sub)
    (raw_sub / "frames").mkdir(parents=True)
    for f in frames:
        shutil.copy(f, raw_sub / "frames" / f.name)
    shutil.copy(job_dir / "videos/output.mp4", raw_sub / "video.mp4")

    # 统一安全留边 2px（矿工旧表的 FRAME_MARGIN=1 会把宽袖贴到 1px 边）；place_sheet 内部读模块全局。
    mpg.FRAME_MARGIN = 2
    cells, placement, stats = mpg.place_sheet(frames, FRAME_W)
    sheet = Image.new("RGBA", (FRAME_W * len(cells), FRAME_H), (0, 0, 0, 0))
    for i, cell in enumerate(cells):
        sheet.alpha_composite(cell, (i * FRAME_W, 0))
    out = OUT_DIR / f"{spec['name']}.webp"
    sheet.save(out, "WEBP", quality=92, method=6)

    # 质检：重读成品 WebP，核 12 帧 / 尺寸 / 留白 / 绿主导像素
    back = np.asarray(Image.open(out).convert("RGBA")).astype(np.int32)
    assert back.shape == (FRAME_H, FRAME_W * FRAME_COUNT, 4), back.shape
    cell_stats = []
    for i in range(FRAME_COUNT):
        a = back[:, i * FRAME_W:(i + 1) * FRAME_W]
        al = a[..., 3]
        ys, xs = np.where(al >= 8)
        box = [int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1]
        semi = (al > 0) & (al <= 128)
        excess = np.maximum(0, a[..., 1] - np.maximum(a[..., 0], a[..., 2]))
        edge = np.concatenate([al[0, :], al[-1, :], al[:, 0], al[:, -1]])
        cell_stats.append({
            "index": i, "bbox": box, "h": box[3] - box[1], "w": box[2] - box[0], "bottom": box[3],
            "cx": round((box[0] + box[2]) / 2, 1),
            "marginLeft": box[0], "marginRight": FRAME_W - box[2], "marginTop": box[1], "marginBottom": FRAME_H - box[3],
            "touchEdges": [e for e, v in (("left", box[0] <= 1), ("right", box[2] >= FRAME_W - 1), ("top", box[1] <= 1), ("bottom", box[3] >= FRAME_H - 1)) if v],
            "edgeGreenP95": round(float(np.percentile(excess[semi], 95)), 1) if semi.any() else 0.0,
            "greenDominantPx": int(((a[..., 1] > a[..., 0] + 40) & (a[..., 1] > a[..., 2] + 40) & (al > 0)).sum()),
            "borderAlphaMax": int(edge.max()),
        })
    report = {
        **spec,
        "file": str(out.relative_to(ROOT)),
        "bytes": out.stat().st_size,
        "frameCount": FRAME_COUNT,
        "frameWidth": FRAME_W,
        "frameHeight": FRAME_H,
        "frameMs": mpg.FRAME_MS,
        "sheet": [sheet.width, sheet.height],
        "originX": placement["originX"],
        "originXMirrored": placement["originXMirrored"],
        "bodyCenterX": placement["firstFrameBodyCenterX"],
        "placement": placement,
        "sourceFrames": [str(p) for p in frames],
        "rawArchive": str(raw_sub.relative_to(ROOT)),
        "measured": {
            "firstFrameHeight": cell_stats[0]["h"],
            "firstFrameBottom": cell_stats[0]["bottom"],
            "figureHMin": min(c["h"] for c in cell_stats),
            "figureHMax": max(c["h"] for c in cell_stats),
            "bottomMin": min(c["bottom"] for c in cell_stats),
            "bottomMax": max(c["bottom"] for c in cell_stats),
            "widthMin": min(c["w"] for c in cell_stats),
            "widthMax": max(c["w"] for c in cell_stats),
            "minMargin": min(min(c["marginLeft"], c["marginRight"], c["marginTop"], c["marginBottom"]) for c in cell_stats),
            "touchEdges": sorted({e for c in cell_stats for e in c["touchEdges"]}),
            "maxEdgeGreenP95": max(c["edgeGreenP95"] for c in cell_stats),
            "greenDominantPx": sum(c["greenDominantPx"] for c in cell_stats),
            "borderAlphaMax": max(c["borderAlphaMax"] for c in cell_stats),
        },
        "cells": cell_stats,
    }
    (EV / f"{spec['name']}-report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n")
    print(spec["name"], json.dumps({k: report[k] for k in ("frameCount", "frameWidth", "frameHeight", "frameMs", "hitFrame", "originX", "bytes", "placement", "measured")}, ensure_ascii=False))
    return report


def make_contact(reports: list[dict], out: Path) -> None:
    pad, label_h, gap, head_h = 10, 22, 16, 34
    cols = FRAME_COUNT
    w = pad * 2 + FRAME_W * cols
    row_h = label_h + FRAME_H + gap
    h = pad * 2 + head_h + row_h * len(reports)
    board = Image.new("RGBA", (w, h), (18, 20, 28, 255))
    d = ImageDraw.Draw(board)
    d.text((pad, 8), f"Jiangfei attack strips · {FRAME_COUNT}f × {FRAME_W}×{FRAME_H} · WebP q92 · green=bottom394 · blue=originX · ★=hitFrame", fill=(210, 214, 228, 255))
    for row, rep in enumerate(reports):
        sheet = Image.open(ROOT / rep["file"]).convert("RGBA")
        y0 = pad + head_h + row * row_h
        m = rep["measured"]
        d.text((pad + 2, y0 + 2), f"{rep['name']} / {rep['label']} · job {rep['jobId']} · first h={m['firstFrameHeight']} bottom={m['firstFrameBottom']} · h {m['figureHMin']}–{m['figureHMax']} · bottom {m['bottomMin']}–{m['bottomMax']} · originX {rep['originX']} · hit f{rep['hitFrame']:02d} · limit {rep['placement']['scaleLimit']}", fill=(236, 218, 150, 255))
        fy = y0 + label_h
        board.alpha_composite(sheet, (pad, fy))
        ox = int(round(rep["originX"] * FRAME_W))
        for i in range(cols):
            x = pad + i * FRAME_W
            d.rectangle((x, fy, x + FRAME_W - 1, fy + FRAME_H - 1), outline=(64, 70, 92, 255))
            d.line((x, fy + 394, x + FRAME_W - 1, fy + 394), fill=(86, 220, 140, 110))
            d.line((x + ox, fy + 10, x + ox, fy + 394), fill=(86, 150, 240, 110))
            color = (255, 224, 110, 255) if i == rep["hitFrame"] else (190, 196, 214, 255)
            d.text((x + 5, fy + 4), f"f{i:02d}" + (" ★hit" if i == rep["hitFrame"] else ""), fill=color)
    board.convert("RGB").save(out, "PNG", optimize=True)


def build_yizhi_anchored() -> dict:
    """v1 纯绿幕动作序列：角色锚定单缩放（站立 371 / 底 394 / 中心 170）+ 椭圆羽化收束过大光环。

    底色键用技能脚本 key_out（与矿工同口径），帧按同一仿射固定缩放（不是逐帧 fit），
    所以角色身高、脚底、中心在所有帧严格一致；椭圆遮罩只削外层光环，内圈 0.88 不碰角色。
    """
    sk_spec = importlib.util.spec_from_file_location("kunning_attack_walk_skill", ROOT / ".dsh/skills/avm-8dir-sprite/scripts/make-walk-sheet.py")
    sk = importlib.util.module_from_spec(sk_spec)
    sys.modules[sk_spec.name] = sk
    sk_spec.loader.exec_module(sk)

    frames = sorted((YIZHI_RAW / "frames").glob("f*.png"))[:FRAME_COUNT]
    if len(frames) != FRAME_COUNT:
        raise SystemExit(f"yizhi: 期望 {FRAME_COUNT} 帧，实际 {len(frames)}")
    out = OUT_DIR / "cast_yizhi.webp"
    # 用 v1 出厂首帧量出角色身高/脚底/中心（raw 816×1080）
    probe = sk.key_out(np.asarray(Image.open(frames[0]).convert("RGB"), dtype=np.float32)).astype(np.float32)
    a0 = probe[..., 3]
    ys, xs = np.where(a0 > 60)
    cx_raw = (xs.min() + xs.max() + 1) / 2.0
    feet_raw = float(ys.max() + 1)
    h_raw = float(ys.max() + 1 - ys.min())
    s = FIGURE_H / h_raw
    dst_cx, dst_feet = 170.0, 394.0
    inv = (1 / s, 0, cx_raw - dst_cx / s, 0, 1 / s, feet_raw - dst_feet / s)
    yy, xx = np.mgrid[0:FRAME_H, 0:FRAME_W].astype(np.float32)
    rr = np.sqrt(((xx - 170) / 170.0) ** 2 + ((yy - 208.5) / 215.0) ** 2)
    tt = np.clip((rr - 0.88) / (0.965 - 0.88), 0, 1)
    mask = 1.0 - (tt * tt * (3 - 2 * tt))
    cells = []
    for fpath in frames:
        rgb = np.asarray(Image.open(fpath).convert("RGB"), dtype=np.float32)
        rgba = sk.key_out(rgb).astype(np.float32)
        rgba[..., :3] = np.clip(rgba[..., :3], 0, 255)
        im = Image.fromarray(rgba.astype(np.uint8), "RGBA")
        tf = im.transform((FRAME_W, FRAME_H), Image.AFFINE, inv, resample=Image.BICUBIC)
        arr = np.asarray(tf).astype(np.float32)
        arr[..., 3] *= mask
        arr[..., 3][:2, :] = 0; arr[..., 3][-2:, :] = 0; arr[..., 3][:, :2] = 0; arr[..., 3][:, -2:] = 0
        arr[arr[..., 3] < 8] = 0
        cell = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGBA")
        cell = mpg.despill_full(cell)
        cells.append(cell)
    sheet = Image.new("RGBA", (FRAME_W * len(cells), FRAME_H), (0, 0, 0, 0))
    for i, cell in enumerate(cells):
        sheet.alpha_composite(cell, (i * FRAME_W, 0))
    sheet.save(out, "WEBP", quality=92, method=6)

    back = np.asarray(Image.open(out).convert("RGBA")).astype(np.int32)
    cell_stats = []
    for i in range(FRAME_COUNT):
        a = back[:, i * FRAME_W:(i + 1) * FRAME_W]
        al = a[..., 3]
        ys2, xs2 = np.where(al >= 8)
        box = [int(xs2.min()), int(ys2.min()), int(xs2.max()) + 1, int(ys2.max()) + 1]
        semi = (al > 0) & (al <= 128)
        excess = np.maximum(0, a[..., 1] - np.maximum(a[..., 0], a[..., 2]))
        edge = np.concatenate([al[:2, :].ravel(), al[-2:, :].ravel(), al[:, :2].ravel(), al[:, -2:].ravel()])
        cell_stats.append({
            "index": i, "source": f"attack_yizhi_v1/frames/{frames[i].name}", "bbox": box,
            "h": box[3] - box[1], "w": box[2] - box[0], "bottom": box[3], "cx": round((box[0] + box[2]) / 2, 1),
            "marginLeft": box[0], "marginRight": FRAME_W - box[2], "marginTop": box[1], "marginBottom": FRAME_H - box[3],
            "touchEdges": [e for e, v in (("left", box[0] <= 1), ("right", box[2] >= FRAME_W - 1), ("top", box[1] <= 1), ("bottom", box[3] >= FRAME_H - 1)) if v],
            "edgeGreenP95": round(float(np.percentile(excess[semi], 95)), 1) if semi.any() else 0.0,
            "greenDominantPx": int(((a[..., 1] > a[..., 0] + 40) & (a[..., 1] > a[..., 2] + 40) & (al > 0)).sum()),
            "borderAlphaMax": int(edge.max()),
        })
    origin_x = round(dst_cx / FRAME_W, 5)
    report = {
        **YIZHI_SPEC,
        "file": str(out.relative_to(ROOT)),
        "bytes": out.stat().st_size,
        "frameCount": FRAME_COUNT, "frameWidth": FRAME_W, "frameHeight": FRAME_H,
        "frameMs": mpg.FRAME_MS, "sheet": [sheet.width, sheet.height],
        "originX": origin_x, "originXMirrored": round(1 - origin_x, 5), "bodyCenterX": dst_cx,
        "placement": {
            "mode": "anchored-single-affine + elliptical glow window",
            "scale": round(float(s), 5), "firstFrameRawBoxHeight": h_raw, "firstFrameRawFeetY": feet_raw, "firstFrameRawCenterX": cx_raw,
            "scaleLimit": "anchored-baseline", "ellipse": {"center": [170.0, 208.5], "rx": 170.0, "ry": 215.0, "inner": 0.88, "outer": 0.965, "borderWipePx": 2},
            "note": "union-fit would shrink to 252px standing due to huge glow; this preserves 371/394 baseline and trims outer glow with soft ellipse.",
        },
        "sourceFrames": [str(p) for p in frames],
        "rawArchive": "assets-src/kunning/jiangfei/raw/attack_yizhi_v1",
        "measured": {
            "firstFrameHeight": cell_stats[0]["h"], "firstFrameBottom": cell_stats[0]["bottom"],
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
    (EV / "cast_yizhi-report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n")
    print("cast_yizhi", json.dumps({k: report[k] for k in ("frameCount", "frameWidth", "frameHeight", "frameMs", "hitFrame", "originX", "bytes", "placement", "measured")}, ensure_ascii=False))
    return report


def main() -> None:
    reports = [build(spec) for spec in SPECS]
    reports.append(build_yizhi_anchored())
    make_contact(reports, EV / "attack-contact.png")
    merged = {
        "sheetWidth": FRAME_W * FRAME_COUNT,
        "sheetHeight": FRAME_H,
        "frameCount": FRAME_COUNT,
        "frameWidth": FRAME_W,
        "frameHeight": FRAME_H,
        "frameMs": mpg.FRAME_MS,
        "strips": reports,
    }
    (EV / "attack-report.json").write_text(json.dumps(merged, ensure_ascii=False, indent=2) + "\n")


if __name__ == "__main__":
    main()
