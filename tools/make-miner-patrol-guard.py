#!/usr/bin/env python3
"""矿工·巡逻单元 / 矿工·守卫单元 本地素材后期（不调生成模型）。

配套 `assets-src/character/battle/miner-patrol-guard-manifest.json`，沿用矿工技能条
`tools/make-miner-attack-sheets.py` 的播放器契约与 `tools/make-eunuch-guard-attack.py`
的 first-frame / 并集归一做法：

1) `source-plate`：身份源图（绿幕 2048×2048）→ 背景连通绿归一为纯 `#00FF00`，
   需要时把人物居中等比缩进四周留绿的画布（给转圈视频留安全边）。
2) `plate`：左向透明静态图（高 371 / 底边 394）→ 1080×1440 纯绿 3:4 首帧
   （人物高 780 / 脚底 y=1160 / 水平居中），供 sequence 首帧上传。
3) `sheet`：sequence keyed 帧（默认 12 张）→ 横排 WebP（q92）+ 统计 JSON。
   对齐：**全片一个缩放系数**，按首帧站定 bbox 高 371，并集底边 394、
   水平居中、四周至少 1px 透明；并集装不下时整段等比缩小（绝不横裁）。
   `originX` 取**首帧内容中心**在成品帧内的落点 / 帧宽（与
   BATTLE_MINER_ATTACKS 的 miner 算法一致），并保留帧间相对位移。
4) `combine`：把各条 stats 汇总为 manifest 的 `animations` 片段 + 联络表。
5) `verify --manifest ...`：只读复验成品 WebP：12 帧、帧尺寸一致、总宽 <4096、
   每帧最外圈 alpha=0、首帧高 371±3、底边 394、半透明轮廓无明显绿边。
6) `fallback-fist` / `fallback-info`：守卫铁拳 / 可选巡逻信息优势的程序化兜底条
   （静态左向透明图 + 位移/压缩/星芒/速度线 或 雷达扫描弧/粒子/独眼脉动）。
7) `despill-static --folder <dir> --prefix <prefix>`：8 向静态 PNG 满量去绿残
   （g=min(g,max(r,b))，不改 alpha/bbox）。

用法（工作目录 = 仓库根）：
  python3 tools/make-miner-patrol-guard.py source-plate \
      --input <身份源图.png> --out assets-src/character/battle/miner_patrol_turn_source_green.png
  python3 tools/make-miner-patrol-guard.py plate \
      --source public/assets/img/character/battle/miner-patrol/miner_patrol_left.png \
      --out .evidence/character/battle/miner_patrol_left_green.png
  python3 tools/make-miner-patrol-guard.py sheet --skill patrol.scout \
      --frames-dir ~/.dsh/game-material-master/sequence-assets/<job>/keyed \
      --out public/assets/img/character/battle/miner_patrol_attack_scout.webp \
      --stats .evidence/character/battle/stats/patrol_scout.json \
      --job <sequenceJobId> --hit 5 --frame-width 320 \
      --reference public/assets/img/character/battle/miner-patrol/miner_patrol_left.png
  python3 tools/make-miner-patrol-guard.py verify \
      --manifest assets-src/character/battle/miner-patrol-guard-manifest.json
"""

from __future__ import annotations

import argparse
import importlib.util
import json
import math
from collections import deque
from datetime import datetime
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent

FRAME_H = 400
FRAME_COUNT = 12
FRAME_MS = 55
DIRS = ["down", "down_left", "left", "up_left", "up", "up_right", "right", "down_right"]
FIGURE_H = 371
FIGURE_BOTTOM = 394
FRAME_MARGIN = 1
GREEN = (0, 255, 0)
CANVAS_W, CANVAS_H = 1080, 1440
CANVAS_FIGURE_H = 780
CANVAS_FEET_Y = 1160
CANVAS_CX = 600

OUT_DIR = ROOT / "public/assets/img/character/battle"
ASSET_DIR = ROOT / "assets-src/character/battle"

SKILLS = {
    "miner.sweep": {
        "unit": "clear",
        "label": "钻臂横扫",
        "file": "miner_attack_sweep.webp",
        "hit": 5,
        "reference": "public/assets/img/character/battle/miner/miner_left.png",
        "note": "Q版清除单元 AI 动作序列（MiniMax-H3，严格左侧身不转体）：钻头臂从右上向左下横扫，自带黄橙弧光；帧宽 340。",
    },
    "miner.thrust": {
        "unit": "clear",
        "label": "钻头突进",
        "file": "miner_attack_thrust.webp",
        "hit": 5,
        "reference": "public/assets/img/character/battle/miner/miner_left.png",
        "note": "Q版清除单元 AI 动作序列：蓄力→前倾钻头直线突刺→命中火花→回收，帧宽 340。",
    },
    "miner.quake": {
        "unit": "clear",
        "label": "核心脉冲·砸地",
        "file": "miner_attack_quake.webp",
        "hit": 5,
        "reference": "public/assets/img/character/battle/miner/miner_left.png",
        "note": "Q版清除单元 AI 动作序列：举钻蓄力→原地小跳→砸地火焰爆发→起身回位，帧宽 340。",
    },
    "patrol.scout": {
        "unit": "patrol",
        "label": "侦查攻击",
        "file": "miner_patrol_attack_scout.webp",
        "hit": 5,
        "reference": "public/assets/img/character/battle/miner-patrol/miner_patrol_left.png",
        "note": "轻量突刺/扫描斩击；命中帧取前伸峰值（逐帧看联络表定，0 起）。",
    },
    "guard.fist": {
        "unit": "guard",
        "label": "铁拳进攻",
        "file": "miner_guard_attack_fist.webp",
        "hit": 5,
        "reference": "public/assets/img/character/battle/miner-guard/miner_guard_left.png",
        "note": "重拳/前冲一拳；命中帧取拳头前伸峰值（逐帧看联络表定，0 起）。",
    },
    "patrol.info": {
        "unit": "patrol",
        "label": "信息优势",
        "file": "miner_patrol_attack_info.webp",
        "hit": 4,
        "reference": "public/assets/img/character/battle/miner-patrol/miner_patrol_left.png",
        "note": "举臂/雷达扫描施法；命中帧取扫描峰值（逐帧看联络表定，0 起）。",
    },
}


def _load_module(name: str, rel: str):
    path = ROOT / rel
    spec = importlib.util.spec_from_file_location(name, path)
    assert spec and spec.loader, f"无法加载 {path}"
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


# 绿度软键 / 去污染 / 连通块清噪 / 字体全部复用已有工具，不另写第二套。
kit = _load_module("miner_patrol_guard_kit", "tools/make-zhou-sit-standup.py")
eg = _load_module("miner_patrol_guard_eg", "tools/make-eunuch-guard-attack.py")


# ------------------------------------------------------------------ source-plate


def source_plate(input_path: Path, out: Path, max_ratio: float, fit_long: int | None) -> None:
    """绿幕身份源图 → 背景连通区归一纯 #00FF00；可选整人缩进安全画布。"""
    image = Image.open(input_path).convert("RGB")
    arr = np.asarray(image).astype(np.int16)
    greenness = arr[..., 1] - np.maximum(arr[..., 0], arr[..., 2])
    cand = greenness > 55
    h, w = cand.shape
    visited = np.zeros((h, w), dtype=bool)
    queue: deque[tuple[int, int]] = deque()
    for x in range(w):
        for y in (0, h - 1):
            if cand[y, x] and not visited[y, x]:
                visited[y, x] = True
                queue.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if cand[y, x] and not visited[y, x]:
                visited[y, x] = True
                queue.append((y, x))
    while queue:
        y, x = queue.popleft()
        for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
            if 0 <= ny < h and 0 <= nx < w and cand[ny, nx] and not visited[ny, nx]:
                visited[ny, nx] = True
                queue.append((ny, nx))
    out_arr = arr.copy()
    out_arr[visited] = GREEN
    ys, xs = np.where(~visited)
    box = (int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1)
    canvas = Image.fromarray(out_arr.astype(np.uint8), "RGB")

    if fit_long is not None:
        crop = canvas.crop(box)
        scale = fit_long / max(crop.size)
        nw, nh = max(1, round(crop.width * scale)), max(1, round(crop.height * scale))
        crop = crop.resize((nw, nh), Image.Resampling.LANCZOS)
        padded = Image.new("RGB", (w, h), GREEN)
        padded.paste(crop, ((w - nw) // 2, (h - nh) // 2))
        canvas = padded
        a = np.asarray(canvas).astype(np.int16)
        vis = (a[..., 1] - np.maximum(a[..., 0], a[..., 2])) > 55
        ys, xs = np.where(~vis)
        box = (int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1)

    out.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(out, "PNG", optimize=True)
    info = {
        "file": str(out.relative_to(ROOT)) if out.is_relative_to(ROOT) else str(out),
        "canvas": [w, h],
        "figureBox": list(box),
        "figureW": box[2] - box[0],
        "figureH": box[3] - box[1],
        "greenFraction": round(float(visited.mean()), 4),
        "corner": [int(v) for v in np.asarray(canvas)[0, 0]],
    }
    print("[source-plate] " + json.dumps(info, ensure_ascii=False))
    if tuple(info["corner"]) != GREEN:
        raise SystemExit("source-plate 后左上角不是纯绿 #00FF00")


# ------------------------------------------------------------------ plate


def build_plate(source: Path, out: Path, cx: int = CANVAS_CX, figure_h: int = CANVAS_FIGURE_H, feet_y: int = CANVAS_FEET_Y) -> dict:
    """左向透明静态图 → 1080×1440 纯绿 3:4 首帧（默认人物高 780 / 脚底 1160）。

    宽大角色（守卫）做动作时模型容易放大/转身出画：可用 --height 520 之类缩小首帧人物，
    为生成视频留出放大余量；成品切片仍按首帧 bbox 高归一到 371，不影响对齐基准。
    """
    source = source.expanduser().resolve()
    image = Image.open(source).convert("RGBA")
    box = image.getchannel("A").point(lambda v: 255 if v > kit.ALPHA_CUTOFF else 0).getbbox()
    if box is None:
        raise SystemExit(f"{source.name}: 透明图里找不到角色")
    crop = image.crop(box)
    width = max(1, round(crop.width * figure_h / crop.height))
    if width > CANVAS_W - 80:
        width = CANVAS_W - 80
    figure = crop.resize((width, figure_h), Image.Resampling.LANCZOS)
    x = cx - width // 2
    y = feet_y - figure_h
    canvas = Image.new("RGB", (CANVAS_W, CANVAS_H), GREEN)
    canvas.paste(figure, (x, y), figure)
    out = out.expanduser().resolve()
    out.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(out, "PNG", optimize=True)
    info = {
        "skillSource": str(source.relative_to(ROOT)) if source.is_relative_to(ROOT) else str(source),
        "file": str(out),
        "canvas": [CANVAS_W, CANVAS_H],
        "figureBox": [x, y, x + width, y + figure_h],
        "figureH": figure_h,
        "figureW": width,
        "feetY": feet_y,
        "centerX": cx,
        "green": "#00FF00",
        "sourceBox": list(box),
    }
    print("[plate] " + json.dumps(info, ensure_ascii=False))
    return info


# ------------------------------------------------------------------ sheet


def measure_cell(rgba: np.ndarray) -> dict:
    box = eg.robust_bbox(rgba)
    if box is None or (box[3] - box[1]) < 60:
        return {"empty": True}
    left, top, right, bottom = box
    return {
        "bbox": [int(left), int(top), int(right), int(bottom)],
        "w": int(right - left),
        "h": int(bottom - top),
        "cx": (left + right) / 2,
        "bottom": int(bottom),
    }


def despill_full(cell: Image.Image) -> Image.Image:
    """终检前把任何残留绿度（g > max(r,b) 的部分）全部扣掉：只动绿通道、不动 alpha/轮廓。

    sequence 自带 keying 的 despill=0.65 会留 35% 绿度；LANCZOS 缩放又可能把绿边混进
    半透明像素。这里对成品帧做一次满量 despill（g = min(g, max(r,b))），
    保证半透明边缘/眼周残光不再带绿边（黄绿残光会偏暖黄）。
    """
    arr = np.asarray(cell).astype(np.int16).copy()
    rgb = arr[..., :3]
    excess = np.maximum(0, rgb[..., 1] - np.maximum(rgb[..., 0], rgb[..., 2]))
    rgb[..., 1] -= excess
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGBA")


def despill_static(folder: Path, prefix: str) -> None:
    """对 8 向静态 PNG 做满量 despill（同 attack strip 口径：g = min(g, max(r,b))）。

    make-static-sprite.py 自带 key_out 的 0.9 系 desppill 会留约 10% 绿度（旧 miner 同款
    p95 43–51）；这里只清半透明/边缘残绿，不改 alpha、不改 bbox。
    """
    for direction in DIRS:
        path = folder / f"{prefix}_{direction}.png"
        image = Image.open(path).convert("RGBA")
        arr = np.asarray(image).astype(np.int16)
        alpha = arr[..., 3]
        semi = (alpha >= 1) & (alpha <= 128)
        before = arr[..., 1][semi] - np.maximum(arr[..., 0][semi], arr[..., 2][semi]) if semi.any() else np.zeros(1)
        cleaned = despill_full(image)
        c = np.asarray(cleaned)[..., 3]
        assert np.array_equal(c, alpha), f"{path.name}: despill 改了 alpha"
        cleaned.save(path, "PNG", optimize=True)
        a2 = np.asarray(cleaned).astype(np.int16)
        after = a2[..., 1][semi] - np.maximum(a2[..., 0][semi], a2[..., 2][semi]) if semi.any() else np.zeros(1)
        print(f"[despill-static] {path.name}: p95 {float(np.percentile(before,95)):.1f} → {float(np.percentile(after,95)):.1f}")


def place_sheet(frames: list[Path], frame_w: int) -> tuple[list[Image.Image], dict, list[dict]]:
    """N 帧 → 并集归一 → frame_w×400。首帧站定高 → 371；底边 394；水平居中。

    - 全片一个缩放系数（不逐帧缩放、不压扁、不横裁）；
    - 并集太高/太宽时整体等比缩小，并在 placement.scaleLimit 里留痕；
    - originX = 首帧内容中心在成品帧中的 x / 帧宽（矿工 BATTLE_MINER_ATTACKS 算法）。
    """
    rgba_frames, measures, dropped = [], [], []
    for path in frames:
        rgba, stat, drop = eg.prepare(kit.load_frame(path))
        if stat.get("empty") or int(stat["h"]) < 60:
            raise SystemExit(f"{path.name}: 抠像后找不到完整角色")
        rgba_frames.append(rgba)
        measures.append(stat)
        if drop["dropped"]:
            dropped.append({"frame": path.name, **drop})

    left = min(int(m["bbox"][0]) for m in measures)
    top = min(int(m["bbox"][1]) for m in measures)
    right = max(int(m["bbox"][2]) for m in measures)
    bottom = max(int(m["bbox"][3]) for m in measures)
    union_w, union_h = right - left, bottom - top

    body_h = int(measures[0]["h"])
    scale = FIGURE_H / body_h
    limit = "figure"
    max_h = FIGURE_BOTTOM - FRAME_MARGIN
    max_w = frame_w - 2 * FRAME_MARGIN
    if union_h * scale > max_h:
        scale = max_h / union_h
        limit = "height"
    if union_w * scale > max_w:
        scale = max_w / union_w
        limit = "width"
    width = max(1, round(union_w * scale))
    height = max(1, round(union_h * scale))
    draw_x = int(round((frame_w - width) / 2))
    draw_x = max(FRAME_MARGIN, min(frame_w - FRAME_MARGIN - width, draw_x)) if frame_w - width >= 2 * FRAME_MARGIN else max(0, min(frame_w - width, draw_x))
    draw_y = FIGURE_BOTTOM - height

    cells, stats = [], []
    for index, rgba in enumerate(rgba_frames):
        crop = Image.fromarray(rgba).crop((left, top, right, bottom))
        scaled = crop.resize((width, height), Image.Resampling.LANCZOS)
        cell = Image.new("RGBA", (frame_w, FRAME_H), (0, 0, 0, 0))
        cell.alpha_composite(scaled, (draw_x, draw_y))
        cell = eg.clean(cell)
        cell = despill_full(cell)
        box = cell.getchannel("A").point(lambda v: 255 if v > kit.ALPHA_CUTOFF else 0).getbbox()
        if box is None:
            raise SystemExit("成品帧是空的")
        cells.append(cell)
        stats.append(
            {
                "index": index,
                "source": frames[index].name,
                "bbox": [int(box[0]), int(box[1]), int(box[2]), int(box[3])],
                "h": int(box[3] - box[1]),
                "w": int(box[2] - box[0]),
                "bottom": int(box[3]),
                "cx": round((box[0] + box[2]) / 2, 1),
                "feetCx": round(
                    (float(measures[index].get("feetCx", measures[index]["cx"])) - left) * scale + draw_x,
                    1,
                ),
                "touchLeft": bool(box[0] <= 0),
                "touchRight": bool(box[2] >= frame_w),
                "touchTop": bool(box[1] <= 0),
                "touchBottom": bool(box[3] >= FRAME_H),
            }
        )
    placement = {
        "unionBox": [left, top, right, bottom],
        "unionW": union_w,
        "unionH": union_h,
        "scale": round(float(scale), 5),
        "scaledW": width,
        "scaledH": height,
        "drawX": draw_x,
        "drawY": draw_y,
        "scaleLimit": limit,
        "bodyHeight": round(body_h * scale, 1),
        "firstFrameBodyCenterX": round(draw_x + (float(measures[0]["cx"]) - left) * scale, 2),
        "originX": round((draw_x + (float(measures[0]["cx"]) - left) * scale) / frame_w, 5),
        "originXMirrored": round(1.0 - (draw_x + (float(measures[0]["cx"]) - left) * scale) / frame_w, 5),
        "removedNoise": dropped,
    }
    return cells, placement, stats


def build_sheet(
    skill: str,
    frames_dir: Path,
    out: Path,
    stats_path: Path,
    job: str,
    hit: int,
    frame_w: int,
    label: str | None = None,
    note: str | None = None,
) -> dict:
    meta = SKILLS[skill]
    frames = sorted(frames_dir.glob("f*.png"))[:FRAME_COUNT]
    if len(frames) != FRAME_COUNT:
        raise SystemExit(f"{skill}: 期望 {FRAME_COUNT} 帧，实际 {len(frames)}（{frames_dir}）")
    if frame_w < 272 or frame_w > 400:
        raise SystemExit("frame-width 须在 272–400（单帧高 400 基准，12 帧总宽 <4096）")
    if frame_w * FRAME_COUNT >= 4096:
        raise SystemExit("12×frame-width 必须 < 4096（手机纹理上限）")
    cells, placement, stats = place_sheet(frames, frame_w)

    out = out.expanduser().resolve()
    out.parent.mkdir(parents=True, exist_ok=True)
    sheet = Image.new("RGBA", (frame_w * len(cells), FRAME_H), (0, 0, 0, 0))
    for index, cell in enumerate(cells):
        sheet.alpha_composite(cell, (index * frame_w, 0))
    sheet.save(out, "WEBP", quality=92, method=6)

    heights = [int(s["h"]) for s in stats]
    bottoms = [int(s["bottom"]) for s in stats]
    widths = [int(s["w"]) for s in stats]
    centers = [float(s["cx"]) for s in stats]
    result = {
        "skill": skill,
        "unit": meta["unit"],
        "label": label or meta["label"],
        "jobId": job,
        "file": str(out.relative_to(ROOT)),
        "frames": len(cells),
        "frameCount": len(cells),
        "frameWidth": frame_w,
        "frameHeight": FRAME_H,
        "frameMs": FRAME_MS,
        "hitFrame": hit,
        "hitFrameSuggested": hit,
        "originX": placement["originX"],
        "originXMirrored": placement["originXMirrored"],
        "bodyCenterX": placement["firstFrameBodyCenterX"],
        "sheet": [sheet.width, sheet.height],
        "baseline": {
            "figureHeight": FIGURE_H,
            "bottom": FIGURE_BOTTOM,
            "frameHeight": FRAME_H,
            "reference": meta["reference"],
        },
        "placement": placement,
        "measured": {
            "firstFrameHeight": heights[0],
            "figureHMin": min(heights),
            "figureHMax": max(heights),
            "bottomMin": min(bottoms),
            "bottomMax": max(bottoms),
            "widthMin": min(widths),
            "widthMax": max(widths),
            "centerXMin": round(min(centers), 1),
            "centerXMax": round(max(centers), 1),
            "centerXDrift": round(max(centers) - min(centers), 1),
            "touchEdges": sorted(
                {edge for s in stats for edge in ("touchLeft", "touchRight", "touchTop", "touchBottom") if s[edge]}
            ),
        },
        "note": note or meta["note"],
        "cells": stats,
        "generatedAt": datetime.now().astimezone().isoformat(timespec="seconds"),
        "sourceFrames": [str(p) for p in frames],
    }
    stats_path = stats_path.expanduser().resolve()
    stats_path.parent.mkdir(parents=True, exist_ok=True)
    stats_path.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n")
    print(
        f"[sheet] {skill}: {len(cells)}f → {out.name} {sheet.width}×{sheet.height}"
        f" · 首帧高 {heights[0]} · 高 {min(heights)}–{max(heights)} · 底边 {min(bottoms)}–{max(bottoms)}"
        f" · 宽 {min(widths)}–{max(widths)} · originX {placement['originX']} · [{placement['scaleLimit']}]"
        + (f" · 贴边 {result['measured']['touchEdges']}" if result["measured"]["touchEdges"] else " · 无贴边"),
        flush=True,
    )
    return result


# ------------------------------------------------------------------ combine / contact


def write_contact(entries: list[dict], out: Path) -> None:
    pad, label_h, gap = 10, 20, 14
    if not entries:
        return
    frame_w = int(entries[0]["frameWidth"])
    cols = max(len(e["cells"]) for e in entries)
    width = pad * 2 + frame_w * cols
    row_h = label_h + FRAME_H + gap
    height = pad * 2 + 28 + row_h * len(entries)
    board = Image.new("RGBA", (width, height), (18, 20, 28, 255))
    draw = ImageDraw.Draw(board)
    font = kit.font(12)
    small = kit.font(10)
    draw.text(
        (pad, 4),
        f"miner patrol / guard attack (left) · {FRAME_COUNT}f · {frame_w}×{FRAME_H}"
        " · green = bottom 394 · blue = originX · ★ = hitFrame",
        font=font,
        fill=(200, 208, 224, 255),
    )
    for row, part in enumerate(entries):
        sheet = Image.open(ROOT / part["file"]).convert("RGBA")
        fw = int(part["frameWidth"])
        m = part["measured"]
        y0 = pad + 28 + row * row_h
        draw.text(
            (pad, y0),
            f"{part['skill']} / {part['label']} · {part['jobId']} · 首帧高 {m['firstFrameHeight']}"
            f" · 高 {m['figureHMin']}–{m['figureHMax']} · 底边 {m['bottomMin']}–{m['bottomMax']}"
            f" · 宽 {m['widthMin']}–{m['widthMax']} · originX {part['originX']} · hit f{part['hitFrame']:02d}"
            f" [{part['placement']['scaleLimit']}]",
            font=font,
            fill=(170, 210, 180, 255),
        )
        anchor = round(float(part["bodyCenterX"]))
        for index in range(len(part["cells"])):
            cell = sheet.crop((index * fw, 0, (index + 1) * fw, FRAME_H))
            x = pad + index * fw
            y = y0 + label_h
            board.alpha_composite(cell, (x, y))
            draw.line((x, y + FIGURE_BOTTOM, x + fw, y + FIGURE_BOTTOM), fill=(90, 220, 140, 130))
            draw.line((x + anchor, y, x + anchor, y + FRAME_H), fill=(90, 140, 220, 90))
            mark = "★" if index == part["hitFrame"] else ""
            draw.text(
                (x + 2, y - label_h + 3),
                f"f{index:02d}{mark} h={part['cells'][index]['h']}",
                font=small,
                fill=(240, 210, 120, 255) if mark else (200, 206, 220, 255),
            )
    out = out.expanduser().resolve()
    out.parent.mkdir(parents=True, exist_ok=True)
    board.convert("RGB").save(out, "PNG", optimize=True)
    print(f"[contact] → {out} {board.width}×{board.height}")


def combine(stats_paths: list[Path], contact: Path) -> None:
    entries = [json.loads(p.expanduser().read_text()) for p in stats_paths]
    write_contact(entries, contact)


# ------------------------------------------------------------------ fallback-fist


def _burst(size: int, alpha: int = 255) -> Image.Image:
    """冲击闪光贴片（白心+暖金内星+橙红外刺），4× 超采样。"""
    ss = 4
    big = Image.new("RGBA", (size * ss, size * ss), (0, 0, 0, 0))
    draw = ImageDraw.Draw(big)
    c = size * ss / 2
    for n, radii, fill in (
        (11, (0.48, 0.20), (255, 128, 60, int(alpha * 0.80))),
        (9, (0.36, 0.16), (255, 196, 92, int(alpha * 0.92))),
        (7, (0.24, 0.11), (255, 250, 226, alpha)),
    ):
        pts = []
        for k in range(n * 2):
            ang = math.tau * k / (n * 2) - math.pi / 2
            rr = size * ss * radii[0 if k % 2 == 0 else 1]
            pts.append((c + rr * math.cos(ang), c + rr * math.sin(ang)))
        draw.polygon(pts, fill=fill)
    r = size * ss * 0.11
    draw.ellipse((c - r, c - r, c + r, c + r), fill=(255, 255, 255, alpha))
    return big.resize((size, size), Image.Resampling.LANCZOS)


def build_fallback_fist(
    source: Path,
    frames_dir: Path,
    out: Path,
    stats_path: Path,
    frame_w: int,
    hit: int,
) -> dict:
    """守卫铁拳兜底条：静态左向图 + 程序化前冲位移/蓄力压缩/冲击闪光（12 帧）。

    三次 MiniMax 生成（smy71nal18a3be0 / smy71qvnb26e8ef / smy71vcj627dd7b）都被模型
    转成正面或放大出画；这里不再烧额度，用静态图做确定性的 2D 位移与闪光。
    """
    source = source.expanduser().resolve()
    sprite = Image.open(source).convert("RGBA")
    box = sprite.getchannel("A").point(lambda v: 255 if v > kit.ALPHA_CUTOFF else 0).getbbox()
    if box is None:
        raise SystemExit(f"{source.name}: 找不到角色")
    figure = sprite.crop(box)
    fw, fh = figure.size
    W, H = 560, 460
    feet_y = 430
    base_left = 170
    base_box = (base_left, feet_y - fh, base_left + fw, feet_y)
    base_cx = (base_box[0] + base_box[2]) / 2
    # 12 帧：站立 → 后坐蓄力 → 前冲重拳（f05 峰值）→ 收势回位
    dx = [0, 7, 13, 1, -18, -34, -27, -13, -3, 3, 1, 0]
    squash = [1.0, 0.986, 0.972, 0.986, 0.995, 1.0, 0.995, 0.99, 0.985, 0.985, 0.993, 1.0]
    burst_r = [0, 0, 0, 0, 26, 42, 30, 14, 0, 0, 0, 0]
    burst_a = [0, 0, 0, 0, 215, 255, 190, 120, 0, 0, 0, 0]
    trail = [0, 0, 0, 1, 2, 3, 2, 1, 0, 0, 0, 0]

    layers = []
    for i in range(FRAME_COUNT):
        layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        sy = squash[i]
        nh = max(1, round(fh * sy))
        nw = max(1, round(fw * (0.5 + 0.5 * sy)))
        body = figure.resize((nw, nh), Image.Resampling.LANCZOS)
        x = round(base_cx - nw / 2 + dx[i])
        y = feet_y - nh
        layer.alpha_composite(body, (x, y))
        left, right = x, x + nw
        # 冲击闪光：贴在拳锋前方（画面左侧），不超出工作画布
        if burst_r[i] > 0:
            tile = _burst(burst_r[i] * 2, burst_a[i])
            cx = left - burst_r[i] * 0.5
            cy = feet_y - round(nh * 0.62)
            layer.alpha_composite(tile, (round(cx - tile.width / 2), round(cy - tile.height / 2)))
        # 速度线：身后（画面右侧）的暖白短拖尾
        for k in range(trail[i]):
            yy = y + round(nh * (0.30 + 0.12 * k))
            x0 = right - 4
            x1 = right + 26 + 8 * k
            poly = [(x0, yy - 3), (x1, yy), (x0, yy + 3)]
            overlay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
            ImageDraw.Draw(overlay).polygon(poly, fill=(255, 228, 170, 150 - 20 * k))
            layer = Image.alpha_composite(layer, overlay)
        layers.append(layer)

    # 并集 bbox（阈值与成品一致）与归一：首帧高 → 371，底边 394，水平居中。
    boxes = []
    for layer in layers:
        a = np.asarray(layer)[..., 3]
        ys, xs = np.where(a > 40)
        boxes.append((int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1))
    left = min(b[0] for b in boxes)
    top = min(b[1] for b in boxes)
    right = max(b[2] for b in boxes)
    bottom = max(b[3] for b in boxes)
    uw, uh = right - left, bottom - top
    first_h = boxes[0][3] - boxes[0][1]
    scale = FIGURE_H / first_h
    limit = "figure"
    if uh * scale > FIGURE_BOTTOM - FRAME_MARGIN:
        scale = (FIGURE_BOTTOM - FRAME_MARGIN) / uh
        limit = "height"
    if uw * scale > frame_w - 2 * FRAME_MARGIN:
        scale = (frame_w - 2 * FRAME_MARGIN) / uw
        limit = "width"
    width = max(1, round(uw * scale))
    height = max(1, round(uh * scale))
    draw_x = max(0, min(frame_w - width, int(round((frame_w - width) / 2))))
    draw_y = FIGURE_BOTTOM - height

    frames_dir = frames_dir.expanduser().resolve()
    frames_dir.mkdir(parents=True, exist_ok=True)
    cells, stats = [], []
    for i, layer in enumerate(layers):
        crop = layer.crop((left, top, right, bottom)).resize((width, height), Image.Resampling.LANCZOS)
        cell = Image.new("RGBA", (frame_w, FRAME_H), (0, 0, 0, 0))
        cell.alpha_composite(crop, (draw_x, draw_y))
        cell = eg.clean(cell)
        cell.save(frames_dir / f"f{i:02d}.png", "PNG")
        cbox = cell.getchannel("A").point(lambda v: 255 if v > kit.ALPHA_CUTOFF else 0).getbbox()
        cells.append(cell)
        stats.append(
            {
                "index": i,
                "source": f"procedural:f{i:02d}",
                "bbox": [int(cbox[0]), int(cbox[1]), int(cbox[2]), int(cbox[3])],
                "h": int(cbox[3] - cbox[1]),
                "w": int(cbox[2] - cbox[0]),
                "bottom": int(cbox[3]),
                "cx": round((cbox[0] + cbox[2]) / 2, 1),
                "touchLeft": bool(cbox[0] <= 0),
                "touchRight": bool(cbox[2] >= frame_w),
                "touchTop": bool(cbox[1] <= 0),
                "touchBottom": bool(cbox[3] >= FRAME_H),
            }
        )
    sheet = Image.new("RGBA", (frame_w * FRAME_COUNT, FRAME_H), (0, 0, 0, 0))
    for i, cell in enumerate(cells):
        sheet.alpha_composite(cell, (i * frame_w, 0))
    out = out.expanduser().resolve()
    out.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(out, "WEBP", quality=92, method=6)
    body_cx = draw_x + (base_cx - left) * scale
    origin_x = round(body_cx / frame_w, 5)
    heights = [s["h"] for s in stats]
    bottoms = [s["bottom"] for s in stats]
    widths = [s["w"] for s in stats]
    centers = [s["cx"] for s in stats]
    result = {
        "skill": "guard.fist",
        "unit": "guard",
        "label": "铁拳进攻（程序化兜底）",
        "jobId": "procedural:miner_guard_left+12f-lunge-burst-v1",
        "file": str(out.relative_to(ROOT)),
        "frames": FRAME_COUNT,
        "frameCount": FRAME_COUNT,
        "frameWidth": frame_w,
        "frameHeight": FRAME_H,
        "frameMs": FRAME_MS,
        "hitFrame": hit,
        "hitFrameSuggested": hit,
        "originX": origin_x,
        "originXMirrored": round(1.0 - origin_x, 5),
        "bodyCenterX": round(body_cx, 2),
        "sheet": [sheet.width, sheet.height],
        "baseline": {
            "figureHeight": FIGURE_H,
            "bottom": FIGURE_BOTTOM,
            "frameHeight": FRAME_H,
            "reference": "public/assets/img/character/battle/miner-guard/miner_guard_left.png",
        },
        "placement": {
            "unionBox": [left, top, right, bottom],
            "unionW": uw,
            "unionH": uh,
            "scale": round(float(scale), 5),
            "scaledW": width,
            "scaledH": height,
            "drawX": draw_x,
            "drawY": draw_y,
            "scaleLimit": limit,
            "bodyHeight": round(first_h * scale, 1),
            "firstFrameBodyCenterX": round(body_cx, 2),
            "originX": origin_x,
            "originXMirrored": round(1.0 - origin_x, 5),
            "removedNoise": [],
        },
        "measured": {
            "firstFrameHeight": heights[0],
            "figureHMin": min(heights),
            "figureHMax": max(heights),
            "bottomMin": min(bottoms),
            "bottomMax": max(bottoms),
            "widthMin": min(widths),
            "widthMax": max(widths),
            "centerXMin": round(min(centers), 1),
            "centerXMax": round(max(centers), 1),
            "centerXDrift": round(max(centers) - min(centers), 1),
            "touchEdges": sorted(
                {edge for s in stats for edge in ("touchLeft", "touchRight", "touchTop", "touchBottom") if s[edge]}
            ),
        },
        "cells": stats,
        "note": "程序化兜底条：静态 miner_guard_left.png + 蓄力后坐（dx +13/squash 0.972）→ 前冲（dx -34）"
        "→ f05 峰值冲击闪光 → 收势回位；不是 MiniMax 生成动作（三次生成均转正面/放大出画，记录见 discardedGuardJobs）。",
        "generatedAt": datetime.now().astimezone().isoformat(timespec="seconds"),
        "sourceFrames": [str((frames_dir / f"f{i:02d}.png")) for i in range(FRAME_COUNT)],
    }
    stats_path = stats_path.expanduser().resolve()
    stats_path.parent.mkdir(parents=True, exist_ok=True)
    stats_path.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n")
    print(
        f"[fallback-fist] {frame_w}×{FRAME_H}×{FRAME_COUNT} → {out.name} {sheet.width}×{sheet.height}"
        f" · 首帧高 {heights[0]} · 底边 {min(bottoms)}–{max(bottoms)} · 宽 {min(widths)}–{max(widths)}"
        f" · originX {origin_x} · [{limit}]"
    )
    return result


# ------------------------------------------------------------------ fallback-info（可选「信息优势」）


def _radar_arc(radius: float, color: tuple[int, int, int], alpha: int, width: float, start: float = -68, end: float = 48) -> Image.Image:
    """向右上/右方张开的雷达弧（4× 超采样贴片，中心固定在贴片中心）。"""
    size = int(math.ceil(radius * 2 + 40))
    ss = 4
    big = Image.new("RGBA", (size * ss, size * ss), (0, 0, 0, 0))
    draw = ImageDraw.Draw(big)
    c = size * ss / 2
    r = radius * ss
    draw.arc((c - r, c - r, c + r, c + r), start=start, end=end, fill=(*color, alpha), width=max(1, round(width * ss)))
    return big.resize((size, size), Image.Resampling.LANCZOS)


def _soft_glow(size: int, color: tuple[int, int, int], alpha: int) -> Image.Image:
    """径向软光斑。"""
    arr = np.zeros((size, size, 4), dtype=np.float32)
    ys, xs = np.mgrid[0:size, 0:size]
    c = (size - 1) / 2
    dist = np.sqrt((xs - c) ** 2 + (ys - c) ** 2) / max(1.0, size / 2)
    falloff = np.clip(1 - dist, 0, 1) ** 1.6
    arr[..., 0], arr[..., 1], arr[..., 2] = color
    arr[..., 3] = falloff * alpha
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGBA")


def build_fallback_info(
    source: Path,
    frames_dir: Path,
    out: Path,
    stats_path: Path,
    frame_w: int = 272,
    hit: int = 4,
) -> dict:
    """「信息优势」可选条：巡逻单元左向静态图 + 程序化雷达扫描/数据粒子/独眼脉动（12 帧）。"""
    source = source.expanduser().resolve()
    sprite = Image.open(source).convert("RGBA")
    box = sprite.getchannel("A").point(lambda v: 255 if v > kit.ALPHA_CUTOFF else 0).getbbox()
    if box is None:
        raise SystemExit(f"{source.name}: 找不到角色")
    figure = sprite.crop(box)
    fw, fh = figure.size
    W, H = 520, 480
    feet_y = 440
    base_left = 180
    top0 = feet_y - fh
    base_cx = base_left + fw / 2
    # 双脚始终钉在底边 394：不做整体浮动，只做雷达弧/粒子/独眼脉动光效。
    float_dy = [0] * FRAME_COUNT
    eye_c = (base_left + round(fw * 0.22), top0 + round(fh * 0.11))
    dish_c = (base_left + round(fw * 0.78), top0 + round(fh * 0.105))
    # 角度限制在 -40..+46°、最远 52px：光效不超出人物头顶（不把并集撑高压扁首帧）。
    particles = [(14, -34), (27, -22), (40, -38), (53, -18), (35, -8), (22, -28), (48, -32), (12, -15)]

    layers = []
    for i in range(FRAME_COUNT):
        layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        dy = float_dy[i]
        layer.alpha_composite(figure, (base_left, top0 + dy))
        # 雷达弧：两圈错相向外扩散（青→暖金）
        for k, color in ((0, (104, 232, 255)), (1, (255, 206, 104))):
            progress = (i - 1 - k * 2) / 8.0
            if 0 <= progress <= 1:
                radius = 9 + 42 * progress
                alpha = int(20 + 220 * (1 - progress) ** 0.85)
                arc = _radar_arc(radius, color, alpha, 3.2, start=-42, end=48)
                layer.alpha_composite(arc, (round(dish_c[0] - arc.width / 2), round(dish_c[1] - arc.height / 2)))
        # 雷达盘能量光斑
        if 1 <= i <= 10:
            g = _soft_glow(34, (120, 236, 255), 120 if i in (3, 4, 5) else 70)
            layer.alpha_composite(g, (dish_c[0] - 17, dish_c[1] - 17))
        # 独眼脉动
        pulse = [0, 40, 80, 130, 170, 190, 150, 110, 80, 50, 30, 10][i]
        if pulse:
            g = _soft_glow(24 + pulse // 12, (255, 96, 70), pulse)
            layer.alpha_composite(g, (eye_c[0] - g.width // 2, eye_c[1] - g.height // 2))
        # 数据粒子（从雷达盘向右上方漂出）
        if 1 <= i <= 10:
            for idx, (angle, spread) in enumerate(particles):
                p = ((i - 1 + idx * 1.7) / 10.0) % 1.0
                dist = 6 + 46 * p
                ang = math.radians(spread)
                px = dish_c[0] + dist * math.cos(ang)
                py = dish_c[1] + dist * math.sin(ang) - 3 * p
                sz = 2 + (2 if idx % 3 == 0 else 0)
                alpha = int(210 * (1 - p) + 20)
                col = (150, 240, 255, alpha) if idx % 2 == 0 else (255, 222, 140, alpha)
                overlay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
                ImageDraw.Draw(overlay).rectangle((px - sz / 2, py - sz / 2, px + sz / 2, py + sz / 2), fill=col)
                layer = Image.alpha_composite(layer, overlay)
        layers.append(layer)

    boxes = []
    for layer in layers:
        a = np.asarray(layer)[..., 3]
        ys, xs = np.where(a > 40)
        boxes.append((int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1))
    left = min(b[0] for b in boxes)
    top = min(b[1] for b in boxes)
    right = max(b[2] for b in boxes)
    bottom = max(b[3] for b in boxes)
    uw, uh = right - left, bottom - top
    first_h = boxes[0][3] - boxes[0][1]
    scale = FIGURE_H / first_h
    limit = "figure"
    if uh * scale > FIGURE_BOTTOM - FRAME_MARGIN:
        scale = (FIGURE_BOTTOM - FRAME_MARGIN) / uh
        limit = "height"
    if uw * scale > frame_w - 2 * FRAME_MARGIN:
        scale = (frame_w - 2 * FRAME_MARGIN) / uw
        limit = "width"
    width = max(1, round(uw * scale))
    height = max(1, round(uh * scale))
    draw_x = max(0, min(frame_w - width, int(round((frame_w - width) / 2))))
    draw_y = FIGURE_BOTTOM - height

    frames_dir = frames_dir.expanduser().resolve()
    frames_dir.mkdir(parents=True, exist_ok=True)
    cells, stats = [], []
    for i, layer in enumerate(layers):
        crop = layer.crop((left, top, right, bottom)).resize((width, height), Image.Resampling.LANCZOS)
        cell = Image.new("RGBA", (frame_w, FRAME_H), (0, 0, 0, 0))
        cell.alpha_composite(crop, (draw_x, draw_y))
        cell = eg.clean(cell)
        cell = despill_full(cell)
        cell.save(frames_dir / f"f{i:02d}.png", "PNG")
        cbox = cell.getchannel("A").point(lambda v: 255 if v > kit.ALPHA_CUTOFF else 0).getbbox()
        cells.append(cell)
        stats.append(
            {
                "index": i,
                "source": f"procedural-info:f{i:02d}",
                "bbox": [int(cbox[0]), int(cbox[1]), int(cbox[2]), int(cbox[3])],
                "h": int(cbox[3] - cbox[1]),
                "w": int(cbox[2] - cbox[0]),
                "bottom": int(cbox[3]),
                "cx": round((cbox[0] + cbox[2]) / 2, 1),
                "touchLeft": bool(cbox[0] <= 0),
                "touchRight": bool(cbox[2] >= frame_w),
                "touchTop": bool(cbox[1] <= 0),
                "touchBottom": bool(cbox[3] >= FRAME_H),
            }
        )
    sheet = Image.new("RGBA", (frame_w * FRAME_COUNT, FRAME_H), (0, 0, 0, 0))
    for i, cell in enumerate(cells):
        sheet.alpha_composite(cell, (i * frame_w, 0))
    out = out.expanduser().resolve()
    out.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(out, "WEBP", quality=92, method=6)
    body_cx = draw_x + (base_cx - left) * scale
    origin_x = round(body_cx / frame_w, 5)
    heights = [s["h"] for s in stats]
    bottoms = [s["bottom"] for s in stats]
    widths = [s["w"] for s in stats]
    centers = [s["cx"] for s in stats]
    result = {
        "skill": "patrol.info",
        "unit": "patrol",
        "label": "信息优势（程序化雷达扫描 · 可选）",
        "jobId": "procedural:miner_patrol_left+12f-radar-scan-v1",
        "file": str(out.relative_to(ROOT)),
        "frames": FRAME_COUNT,
        "frameCount": FRAME_COUNT,
        "frameWidth": frame_w,
        "frameHeight": FRAME_H,
        "frameMs": FRAME_MS,
        "hitFrame": hit,
        "hitFrameSuggested": hit,
        "originX": origin_x,
        "originXMirrored": round(1.0 - origin_x, 5),
        "bodyCenterX": round(body_cx, 2),
        "sheet": [sheet.width, sheet.height],
        "baseline": {
            "figureHeight": FIGURE_H,
            "bottom": FIGURE_BOTTOM,
            "frameHeight": FRAME_H,
            "reference": "public/assets/img/character/battle/miner-patrol/miner_patrol_left.png",
        },
        "placement": {
            "unionBox": [left, top, right, bottom],
            "unionW": uw,
            "unionH": uh,
            "scale": round(float(scale), 5),
            "scaledW": width,
            "scaledH": height,
            "drawX": draw_x,
            "drawY": draw_y,
            "scaleLimit": limit,
            "bodyHeight": round(first_h * scale, 1),
            "firstFrameBodyCenterX": round(body_cx, 2),
            "originX": origin_x,
            "originXMirrored": round(1.0 - origin_x, 5),
            "removedNoise": [],
        },
        "measured": {
            "firstFrameHeight": heights[0],
            "figureHMin": min(heights),
            "figureHMax": max(heights),
            "bottomMin": min(bottoms),
            "bottomMax": max(bottoms),
            "widthMin": min(widths),
            "widthMax": max(widths),
            "centerXMin": round(min(centers), 1),
            "centerXMax": round(max(centers), 1),
            "centerXDrift": round(max(centers) - min(centers), 1),
            "touchEdges": sorted(
                {edge for s in stats for edge in ("touchLeft", "touchRight", "touchTop", "touchBottom") if s[edge]}
            ),
        },
        "cells": stats,
        "note": "可选条·程序化光效（零生成额度）：静态 miner_patrol_left.png 原地站定 + 头顶雷达盘发射两圈错相青/金扫描弧 + 数据粒子 + 独眼红色脉动（光效收在人物轮廓内，不撑高并集）；"
        "不是 MiniMax 生成动作（无举臂骨架），按任务允许的程序化光效兜底。可重跑：tools/make-miner-patrol-guard.py fallback-info …",
        "generatedAt": datetime.now().astimezone().isoformat(timespec="seconds"),
        "sourceFrames": [str((frames_dir / f"f{i:02d}.png")) for i in range(FRAME_COUNT)],
    }
    stats_path = stats_path.expanduser().resolve()
    stats_path.parent.mkdir(parents=True, exist_ok=True)
    stats_path.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n")
    print(
        f"[fallback-info] {frame_w}×{FRAME_H}×{FRAME_COUNT} → {out.name} {sheet.width}×{sheet.height}"
        f" · 首帧高 {heights[0]} · 底边 {min(bottoms)}–{max(bottoms)} · 宽 {min(widths)}–{max(widths)}"
        f" · originX {origin_x} · [{limit}]"
    )
    return result


# ------------------------------------------------------------------ verify


def verify_assets(manifest_path: Path) -> dict:
    """只读复验成品 WebP；有失败时抛出 SystemExit（非零退出）。"""
    payload = json.loads(manifest_path.read_text())
    failures: list[str] = []
    checked: list[dict] = []
    for part in payload.get("animations", []):
        skill = str(part.get("skill"))
        file = ROOT / str(part.get("file"))
        if not file.exists():
            failures.append(f"{skill}: missing {file}")
            continue
        with Image.open(file) as opened:
            fmt, mode = opened.format, opened.mode
            rgba = np.asarray(opened.convert("RGBA"))
        frame_w, frame_h = int(part["frameWidth"]), int(part["frameHeight"])
        count = int(part["frameCount"])
        if fmt != "WEBP":
            failures.append(f"{skill}: format {fmt} != WEBP")
        if mode != "RGBA":
            failures.append(f"{skill}: mode {mode} != RGBA")
        if frame_h != FRAME_H:
            failures.append(f"{skill}: frame height {frame_h} != {FRAME_H}")
        if rgba.shape[:2] != (frame_h, frame_w * count):
            failures.append(f"{skill}: sheet {rgba.shape[1]}x{rgba.shape[0]} != {frame_w * count}x{frame_h}")
        if count != FRAME_COUNT:
            failures.append(f"{skill}: frames {count} != {FRAME_COUNT}")
        if frame_w * count >= 4096:
            failures.append(f"{skill}: sheet width {frame_w * count} >= 4096")
        hit = int(part.get("hitFrame", -1))
        if not 0 <= hit < count:
            failures.append(f"{skill}: hitFrame {hit} out of range")
        origin = float(part.get("originX", 0))
        if not 0 < origin < 1:
            failures.append(f"{skill}: originX {origin} out of range")

        heights, bottoms, widths, margins = [], [], [], []
        border_max = 0
        for index in range(count):
            cell = rgba[:, index * frame_w:(index + 1) * frame_w, :]
            border = np.concatenate([cell[0, :, 3], cell[-1, :, 3], cell[:, 0, 3], cell[:, -1, 3]])
            border_max = max(border_max, int(border.max()))
            ys, xs = np.where(cell[..., 3] > kit.ALPHA_CUTOFF)
            if len(ys) == 0:
                failures.append(f"{skill} f{index:02d}: empty cell")
                continue
            left, top, right, bottom = int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1
            if border.max() > 0:
                failures.append(f"{skill} f{index:02d}: outermost 1px alpha != 0 (max {int(border.max())})")
            margin = min(left, top, frame_w - right, frame_h - bottom)
            if margin < 1:
                failures.append(f"{skill} f{index:02d}: content touches frame edge ({left},{top},{right},{bottom})")
            heights.append(bottom - top)
            bottoms.append(bottom)
            widths.append(right - left)
            margins.append(margin)

        semi = (rgba[..., 3] >= 1) & (rgba[..., 3] <= 128)
        rgb = rgba[..., :3][semi].astype(np.int16)
        greenness = rgb[:, 1] - np.maximum(rgb[:, 0], rgb[:, 2])
        green_p95 = float(np.percentile(greenness, 95)) if len(greenness) else 0.0
        green_max = int(greenness.max()) if len(greenness) else 0
        hot_frac = float(np.mean(greenness > 32)) if len(greenness) else 0.0
        if green_p95 > 25 or hot_frac > 0.002:
            failures.append(f"{skill}: green fringe residual p95={green_p95:.1f} max={green_max} hot={hot_frac:.4f}")
        if heights and not 368 <= heights[0] <= 374:
            failures.append(f"{skill}: first-frame height {heights[0]} not ~371")
        if bottoms and len(set(bottoms)) != 1:
            failures.append(f"{skill}: bottom varies {sorted(set(bottoms))} (want constant 394)")
        elif bottoms and bottoms[0] != FIGURE_BOTTOM:
            failures.append(f"{skill}: bottom {bottoms[0]} != {FIGURE_BOTTOM}")
        checked.append(
            {
                "skill": skill,
                "file": str(part["file"]),
                "sheet": [int(rgba.shape[1]), int(rgba.shape[0])],
                "frameWidth": frame_w,
                "frameHeight": frame_h,
                "frames": count,
                "firstFrameHeight": heights[0] if heights else None,
                "figureHeightRange": [min(heights), max(heights)] if heights else None,
                "widthRange": [min(widths), max(widths)] if widths else None,
                "bottomRange": [min(bottoms), max(bottoms)] if bottoms else None,
                "minMargin": min(margins) if margins else None,
                "borderAlphaMax": border_max,
                "semiGreenP95": round(green_p95, 1),
                "semiGreenMax": green_max,
                "semiGreenHotFraction": round(hot_frac, 4),
                "originX": origin,
                "hitFrame": hit,
            }
        )
    print(json.dumps({"ok": not failures, "checked": checked, "failures": failures}, ensure_ascii=False, indent=2))
    if failures:
        raise SystemExit(1)
    return {"ok": True, "checked": checked}


# ------------------------------------------------------------------ main


def main() -> None:
    parser = argparse.ArgumentParser(description="矿工·巡逻/守卫单元 本地素材后期")
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_src = sub.add_parser("source-plate")
    p_src.add_argument("--input", type=Path, required=True)
    p_src.add_argument("--out", type=Path, required=True)
    p_src.add_argument("--max-ratio", type=float, default=0.9)
    p_src.add_argument("--fit-long", type=int, default=None, help="把人物等比缩到该长边并居中（给转圈留安全边）")

    p_plate = sub.add_parser("plate")
    p_plate.add_argument("--source", type=Path, required=True)
    p_plate.add_argument("--out", type=Path, required=True)
    p_plate.add_argument("--cx", type=int, default=CANVAS_CX)
    p_plate.add_argument("--height", type=int, default=CANVAS_FIGURE_H)
    p_plate.add_argument("--feet-y", type=int, default=CANVAS_FEET_Y)

    p_sheet = sub.add_parser("sheet")
    p_sheet.add_argument("--skill", required=True, choices=sorted(SKILLS))
    p_sheet.add_argument("--frames-dir", type=Path, required=True)
    p_sheet.add_argument("--out", type=Path, required=True)
    p_sheet.add_argument("--stats", type=Path, required=True)
    p_sheet.add_argument("--job", required=True)
    p_sheet.add_argument("--hit", type=int, default=None)
    p_sheet.add_argument("--frame-width", type=int, default=320)
    p_sheet.add_argument("--label", default=None)
    p_sheet.add_argument("--note", default=None)

    p_comb = sub.add_parser("combine")
    p_comb.add_argument("--stats", type=Path, nargs="+", required=True)
    p_comb.add_argument("--contact", type=Path, required=True)

    p_fb = sub.add_parser("fallback-fist")
    p_fb.add_argument("--source", type=Path, required=True)
    p_fb.add_argument("--frames-dir", type=Path, required=True)
    p_fb.add_argument("--out", type=Path, required=True)
    p_fb.add_argument("--stats", type=Path, required=True)
    p_fb.add_argument("--frame-width", type=int, default=340)
    p_fb.add_argument("--hit", type=int, default=5)

    p_fi = sub.add_parser("fallback-info")
    p_fi.add_argument("--source", type=Path, required=True)
    p_fi.add_argument("--frames-dir", type=Path, required=True)
    p_fi.add_argument("--out", type=Path, required=True)
    p_fi.add_argument("--stats", type=Path, required=True)
    p_fi.add_argument("--frame-width", type=int, default=272)
    p_fi.add_argument("--hit", type=int, default=4)

    p_ds = sub.add_parser("despill-static")
    p_ds.add_argument("--folder", type=Path, required=True)
    p_ds.add_argument("--prefix", required=True)

    p_verify = sub.add_parser("verify")
    p_verify.add_argument("--manifest", type=Path, required=True)

    args = parser.parse_args()
    if args.cmd == "source-plate":
        source_plate(args.input, args.out, args.max_ratio, args.fit_long)
        return
    if args.cmd == "plate":
        build_plate(args.source, args.out, args.cx, args.height, args.feet_y)
        return
    if args.cmd == "sheet":
        hit = args.hit if args.hit is not None else SKILLS[args.skill]["hit"]
        build_sheet(args.skill, args.frames_dir, args.out, args.stats, args.job, hit, args.frame_width, args.label, args.note)
        return
    if args.cmd == "combine":
        combine(args.stats, args.contact)
        return
    if args.cmd == "fallback-fist":
        build_fallback_fist(args.source, args.frames_dir, args.out, args.stats, args.frame_width, args.hit)
        return
    if args.cmd == "fallback-info":
        build_fallback_info(args.source, args.frames_dir, args.out, args.stats, args.frame_width, args.hit)
        return
    if args.cmd == "despill-static":
        despill_static(args.folder.expanduser().resolve(), args.prefix)
        return
    verify_assets(args.manifest)


if __name__ == "__main__":
    main()
