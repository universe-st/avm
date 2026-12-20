#!/usr/bin/env python3
"""太监·幻影 / 金吾卫 四技能「左向」攻击序列帧（2026-12-20 邮件 260）。

四段动画各自一个 sequence job：
- `eunuch.sweep` 拂尘横扫、`eunuch.oil` 袖里阴风（`eunuch_left.png`）；
- `guard.sweep` 铁臂横扫、`guard.oil` 禁军冲撞（`guard_left.png`，慈宁宫金吾卫 / 御膳房禁军共用）。

本脚本只做本地 Pillow 计算（结构沿用 `tools/make-cook-attack.py`）：

1) `first-frame`：把 224×400 的透明左向静态图（人物高 371 / 底边 394）放到
   1080×1440 的纯绿 `#00FF00` 3:4 画布（人物 780 高 / 脚底 y=1160，四周留大片绿幕）。
2) `sheet`：sequence 抽出的 10 张 810×1080 帧 → 400×400、4000×400 横排 WebP（q92）。
   对齐铁律：**全片一个缩放系数**，以首帧站定 bbox 高 371 为基准，按并集 bbox 一次性
   等比缩放与摆放（绝不逐帧缩放、绝不横/纵压扁、绝不裁切）；底边 394，四周至少 1px 透明。
   并集宽高装不下 400×400 时整体等比缩小，保留全部手、脚、兵器和动作。
3) `manifest`：四条结果 + 联络表 → `assets-src/character/battle/eunuch-guard-attack-manifest.json`。
4) `verify`：只读复验成品 WebP（尺寸/帧数/元数据/每帧留白/边缘 alpha/半透明轮廓绿度）。

抠像复用 `tools/make-zhou-sit-standup.py` 的绿度软键（按四角实测背景绿度、剔投影、压绿溢），
不另写第二套。`originX` 由首帧脚底重心在成品帧内的实际 x 算出，不按画布中心猜。
"""

from __future__ import annotations

import argparse
import importlib.util
import json
from datetime import datetime
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent

# 游戏基准：与 eunuch_left.png / guard_left.png 的 alpha bbox 一致
# 帧 400×400、每条 10 帧：10×400 = 4000 < 4096（真机纹理上限）。
# 动作有前伸兵器和衣袖，统一用 400 宽；装不下时只整体等比缩，不裁切。
FRAME_W, FRAME_H = 400, 400
FRAMES = 10
FIGURE_H = 371
FIGURE_BOTTOM = 394
FRAME_MARGIN = 1         # 内容左右各留 1px：不留边就会「贴边」，看起来像被裁
MAX_FIGURE_W = FRAME_W - 2 * FRAME_MARGIN

# 首帧绿幕画布（3:4，与 sequence 输出 810×1080 同比例）
CANVAS_W, CANVAS_H = 1080, 1440
GREEN = (0, 255, 0)
CANVAS_FIGURE_H = 780
CANVAS_FEET_Y = 1160

OUT_DIR = ROOT / "public/assets/img/character/battle"
ASSET_DIR = ROOT / "assets-src/character/battle"

ROLES = {
    "eunuch": {
        "label": "太监·幻影",
        "static": ROOT / "public/assets/img/character/ch01/kitchen/eunuch/eunuch_left.png",
        "centerX": 112.0,
        "feetCx": 114.0,
    },
    "guard": {
        "label": "金吾卫（矿工伪造）",
        "static": ROOT / "public/assets/img/character/ch01/kitchen/guard/guard_left.png",
        "centerX": 111.5,
        "feetCx": 98.5,
    },
}

SKILLS = {
    "eunuch.sweep": {
        "role": "eunuch",
        "label": "拂尘横扫",
        "cx": 600,
        "hitFrame": 4,
        "file": "eunuch_attack_sweep.webp",
    },
    "eunuch.oil": {
        "role": "eunuch",
        "label": "袖里阴风",
        "cx": 600,
        "hitFrame": 4,
        "file": "eunuch_attack_oil.webp",
    },
    "guard.sweep": {
        "role": "guard",
        "label": "铁臂横扫",
        "cx": 600,
        "hitFrame": 4,
        "file": "guard_attack_sweep.webp",
    },
    "guard.oil": {
        "role": "guard",
        "label": "禁军冲撞",
        "cx": 600,
        "hitFrame": 6,
        "file": "guard_attack_oil.webp",
    },
}


def _load_kit():
    path = ROOT / "tools" / "make-zhou-sit-standup.py"
    spec = importlib.util.spec_from_file_location("zhou_sit_standup", path)
    assert spec and spec.loader
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


kit = _load_kit()


# --------------------------------------------------------------- 首帧绿幕


def build_first_frame(skill: str, out: Path) -> dict[str, object]:
    """透明静态图 → 3:4 纯绿画布（人物原地放大，四周留绿）。"""
    spec = SKILLS[skill]
    role = ROLES[spec["role"]]
    source = Image.open(role["static"]).convert("RGBA")
    box = source.getchannel("A").getbbox()
    if box is None:
        raise SystemExit(f"{role['static'].name} 是空图")
    crop = source.crop(box)
    width = max(1, round(crop.width * CANVAS_FIGURE_H / crop.height))
    figure = crop.resize((width, CANVAS_FIGURE_H), Image.Resampling.LANCZOS)
    cx = int(SKILLS[skill]["cx"])
    x = cx - width // 2
    y = CANVAS_FEET_Y - CANVAS_FIGURE_H
    canvas = Image.new("RGB", (CANVAS_W, CANVAS_H), GREEN)
    canvas.paste(figure, (x, y), figure)
    out.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(out, "PNG", optimize=True)
    # 绿幕必须绝对纯净：远离人物的像素一律是 (0,255,0)
    arr = np.asarray(canvas)
    assert tuple(arr[0, 0]) == GREEN, "画布左上角不是纯绿"
    info = {
        "skill": skill,
        "role": spec["role"],
        "file": str(out),
        "canvas": [CANVAS_W, CANVAS_H],
        "green": "#00FF00",
        "figureBox": [x, y, x + width, y + CANVAS_FIGURE_H],
        "figureH": CANVAS_FIGURE_H,
        "feetY": CANVAS_FEET_Y,
        "figureW": width,
        "scaleFromStatic": round(CANVAS_FIGURE_H / (box[3] - box[1]), 4),
        "sourceBox": list(box),
    }
    print(f"[first-frame] {skill} → {out.name} " + json.dumps(info, ensure_ascii=False))
    return info


# --------------------------------------------------------------- 序列帧


def load_frame(path: Path) -> np.ndarray:
    """原始抽帧（810×1080，整张不透明）→ 绿度软键 RGBA。"""
    return kit.load_frame(path)


def components(rgba: np.ndarray, scale: int = 4) -> list[dict[str, object]]:
    """连通块清单（面积 + bbox），跑在 1/scale 的粗掩膜上——只用来判「这块和人物有没有关系」。

    两点实测教训：
    - 全分辨率逐块 floodfill 太慢（几百个 1px 噪点 = 几百次全图扫描）；
    - PIL 的 `ImageDraw.floodfill` 对「第二次 fromarray 出来的图」会静默不生效
      （第一块填进去了，后面全 0），所以这里自己写 BFS，别再用 floodfill。
    """
    mask = rgba[..., 3] > kit.ALPHA_CUTOFF
    mask[:2, :] = False
    mask[-2:, :] = False
    mask[:, :2] = False
    mask[:, -2:] = False
    small = Image.fromarray((mask * 255).astype(np.uint8), "L").resize(
        (max(1, mask.shape[1] // scale), max(1, mask.shape[0] // scale)), Image.BOX
    )
    coarse = np.asarray(small) > 110
    height, width = coarse.shape
    label = np.zeros((height, width), dtype=np.int32)
    found: list[dict[str, object]] = []
    for sy, sx in np.argwhere(coarse):
        sy, sx = int(sy), int(sx)
        if label[sy, sx] != 0:
            continue
        current = len(found) + 1
        stack = [(sy, sx)]
        label[sy, sx] = current
        count = 0
        min_x, max_x, min_y, max_y = width, 0, height, 0
        while stack:
            y, x = stack.pop()
            count += 1
            min_x, max_x = min(min_x, x), max(max_x, x)
            min_y, max_y = min(min_y, y), max(max_y, y)
            for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
                if 0 <= ny < height and 0 <= nx < width and coarse[ny, nx] and label[ny, nx] == 0:
                    label[ny, nx] = current
                    stack.append((ny, nx))
        found.append(
            {
                "area": count,
                "bbox": [
                    min_x * scale,
                    min_y * scale,
                    (max_x + 1) * scale,
                    (max_y + 1) * scale,
                ],
            }
        )
    return found


def _touches(a: list[int], b: list[int], gap: int) -> bool:
    """两个 bbox 外扩 gap 后是否相交（用于把油花/刀身这类「贴着人物飞出去」的块串起来）。"""
    return not (
        a[2] + gap < b[0] or b[2] + gap < a[0] or a[3] + gap < b[1] or b[3] + gap < a[1]
    )


def keep_components(comps: list[dict[str, object]], frame_w: int) -> tuple[list[int], list[int]]:
    """留下人物本体 + 贴着它的块（飞出的油花 / 手里的刀），丢掉孤立碎点与外圈噪点。

    判据（两道）：
    1. 面积 ≥ max(24, 最大块面积 × 0.3%)——粗掩膜上的噪点直接清掉；
    2. 与最大块「链式相连」：bbox 外扩 10% 画幅宽后接得上（油花是一条链，角落孤立亮条接不上）。
    """
    if not comps:
        return [], []
    main = max(range(len(comps)), key=lambda i: int(comps[i]["area"]))
    min_area = max(24, int(int(comps[main]["area"]) * 0.003))
    gap = max(12, int(frame_w * 0.10))
    keep = {main}
    changed = True
    while changed:
        changed = False
        for index, comp in enumerate(comps):
            if index in keep or int(comp["area"]) < min_area:
                continue
            if any(_touches(comp["bbox"], comps[k]["bbox"], gap) for k in keep):
                keep.add(index)
                changed = True
    return sorted(keep), [i for i in range(len(comps)) if i not in keep]


def robust_bbox(rgba: np.ndarray) -> tuple[int, int, int, int] | None:
    """内容包围盒：3×3 开运算定框（只用来定框，不改 alpha），并作废画面最外圈。

    坑（SKILL §4.4）：绿幕边缘的压缩噪点 alpha 残留会让 `alpha > 8` 得到整张画布，
    缩放后帧宽超框、draw_x 变负 → 横向切掉半身。
    """
    alpha = Image.fromarray(rgba[..., 3])
    opened = alpha.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(3))
    mask = np.asarray(opened) > kit.ALPHA_CUTOFF
    mask[:2, :] = False
    mask[-2:, :] = False
    mask[:, :2] = False
    mask[:, -2:] = False
    ys, xs = np.where(mask)
    if len(ys) < 500:
        return None
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1


def measure(rgba: np.ndarray) -> dict[str, object]:
    box = robust_bbox(rgba)
    if box is None:
        return {"empty": True}
    left, top, right, bottom = box
    return {
        "bbox": [left, top, right, bottom],
        "w": int(right - left),
        "h": int(bottom - top),
        "cx": (left + right) / 2,
        "bottom": int(bottom),
    }


def decontaminate(rgba: np.ndarray, core_alpha: int = 200, rounds: int = 8) -> np.ndarray:
    """边缘去污染（matte decontamination）：半透明像素的 RGB 换成最近的不透明色。

    实测（本次）：视频里快速挥动的手/菜刀会留下**黄绿色运动残影**，绿度键把它们判成
    半透明但保留了本身偏绿/偏黄的 RGB——合成到深色背景上就是一圈发脏的墨绿/土黄晕。
    把半透明像素的颜色换成紧邻的不透明像素颜色后，同样的 alpha 看上去就是干净的软边。
    """
    rgb = rgba[..., :3].astype(np.float32)
    alpha = rgba[..., 3].astype(np.float32)
    core = alpha >= core_alpha
    if not core.any():
        return rgba
    known = core.copy()
    known_rgb = rgb.copy()
    unknown = (alpha > 0) & ~core
    for _ in range(rounds):
        if not unknown.any():
            break
        acc = np.zeros_like(rgb)
        count = np.zeros(alpha.shape, dtype=np.float32)
        for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1), (-1, -1), (-1, 1), (1, -1), (1, 1)):
            shifted_known = np.roll(np.roll(known, dy, 0), dx, 1)
            shifted_rgb = np.roll(np.roll(known_rgb, dy, 0), dx, 1)
            acc += shifted_rgb * shifted_known[..., None]
            count += shifted_known
        fill = unknown & (count > 0)
        if not fill.any():
            break
        rgb[fill] = acc[fill] / count[fill][:, None]
        known_rgb[fill] = rgb[fill]
        known |= fill
        unknown &= ~fill
    out = rgba.copy()
    out[..., :3] = np.clip(rgb, 0, 255).astype(np.uint8)
    return out


def prepare(rgba: np.ndarray) -> tuple[np.ndarray, dict[str, object], dict[str, object]]:
    """一帧：清掉与人物无关的碎块 → 定 bbox。

    不把「只认脚底连通块」那套搬过来：菜刀横扫/泼油里刀身与油花**本来就该飞出去**，
    按脚底连通块一清就把刀和油花吃掉了（突刺那版是反过来的需求）。

    坑（本次实测）：MiniMax 的绿幕里散着几十上百个 alpha 40~80 的孤立噪点，有的正好
    落在画面边缘。`robust_bbox` 的 3×3 开运算挡不住 2~3px 的簇，结果并集 bbox 被撑到
    「几乎整幅画」——人物被压到 267px 高（该 371）。所以这里按粗连通块**只保留与人物
    链式相连的区域**，框外一律清零。
    """
    comps = components(rgba)
    keep, drop = keep_components(comps, rgba.shape[1])
    out = rgba.copy()
    if keep:
        bounds = [min(int(comps[i]["bbox"][0]) for i in keep),
                  min(int(comps[i]["bbox"][1]) for i in keep),
                  max(int(comps[i]["bbox"][2]) for i in keep),
                  max(int(comps[i]["bbox"][3]) for i in keep)]
        mask = np.zeros(out.shape[:2], dtype=bool)
        for i in keep:
            box = comps[i]["bbox"]
            mask[max(0, box[1] - 4):box[3] + 4, max(0, box[0] - 4):box[2] + 4] = True
        out[..., 3][~mask] = 0
    dropped_area = sum(int(comps[i]["area"]) for i in drop)
    out = decontaminate(out)
    stat = measure(out)
    if not stat.get("empty"):
        # 脚底横向重心：站立/跺脚时最稳的落点参照（bbox 中心会被手里的刀带偏）。
        alpha = out[..., 3] > 60
        bottom = int(stat["bbox"][3])
        low = alpha[max(0, bottom - 40):bottom]
        xs = np.where(low.any(axis=0))[0]
        stat["feetCx"] = round(float(xs.mean()), 1) if len(xs) else float(stat["cx"])
    return out, stat, {"dropped": len(drop), "droppedArea": dropped_area}


def clean(frame: Image.Image) -> Image.Image:
    data = np.asarray(frame).copy()
    data[data[..., 3] < 16] = 0
    return Image.fromarray(data)


def place_sheet(
    skill: str, frames: list[Path], frame_w: int = FRAME_W, frame_h: int = FRAME_H
) -> tuple[list[Image.Image], dict[str, object], list[dict[str, object]]]:
    """10 帧 → 并集归一 → 400×400 画布（一次缩放 + 一个 draw_x/draw_y，位移保留）。

    缩放：首帧站定 bbox 高 → 371，全片同一个系数；并集顶到画幅时整体等比缩小。
    落点：底边 394；水平方向让**首帧脚底重心**落在该角色静态图的脚底重心，
    也就是 originX = B/400 —— 站立→出招不跳脚，左右镜像时也不会横移。
    """
    role = ROLES[SKILLS[skill]["role"]]
    rgba_frames, measures, dropped = [], [], []
    for path in frames:
        rgba, stat, drop = prepare(load_frame(path))
        if stat.get("empty"):
            raise SystemExit(f"{path.name}: 抠像后找不到角色")
        rgba_frames.append(rgba)
        measures.append(stat)
        if drop["dropped"]:
            dropped.append({"frame": path.name, **drop})

    left = min(int(m["bbox"][0]) for m in measures)
    top = min(int(m["bbox"][1]) for m in measures)
    right = max(int(m["bbox"][2]) for m in measures)
    bottom = max(int(m["bbox"][3]) for m in measures)
    union_w, union_h = right - left, bottom - top

    # 缩放：目标「人物高 371」，用**首帧**（站定姿势，等于静态图的姿势）的 bbox 高当人物高，
    # 而不是并集高——拂尘举过头顶 / 冲撞前倾压低时，用并集高会把站立姿势放大或缩小。
    # 全片仍只有一个系数；并集顶到 394 高 / 398 宽时才整体等比缩小。
    body_h = int(measures[0]["h"])
    scale = FIGURE_H / body_h
    limit = "figure"
    if union_h * scale > FIGURE_BOTTOM - 1:      # 顶到画幅上沿（留 1px）
        scale = (FIGURE_BOTTOM - 1) / union_h
        limit = "height"
    if union_w * scale > MAX_FIGURE_W:            # 顶到画幅左右沿
        scale = MAX_FIGURE_W / union_w
        limit = "width"
    width_limited = limit == "width"
    width = max(1, round(union_w * scale))
    height = max(1, round(union_h * scale))
    draw_y = FIGURE_BOTTOM - height

    # 水平落点：锚点 = 首帧脚底重心，理想值取静态图脚底重心，
    # 被画幅逼住时取「能放下并集的最近位置」。
    anchor_ref = float(measures[0].get("feetCx", measures[0]["cx"]))
    offset = (anchor_ref - left) * scale          # 锚点距并集左缘的距离
    # 能留 1px 就留 1px（避免看起来像被裁）；宽度顶满时（sweep 399/400）只留一侧。
    margin = FRAME_MARGIN
    lo = margin + offset
    hi = frame_w - margin - width + offset
    anchor = float(min(max(float(role["feetCx"]), lo), max(lo, hi)))
    draw_x = int(round(anchor - offset))
    draw_x = max(0, min(frame_w - width, draw_x))

    cells, stats = [], []
    for rgba in rgba_frames:
        crop = Image.fromarray(rgba).crop((left, top, right, bottom))
        scaled = crop.resize((width, height), Image.Resampling.LANCZOS)
        cell = Image.new("RGBA", (frame_w, frame_h), (0, 0, 0, 0))
        cell.alpha_composite(scaled, (draw_x, draw_y))
        cell = clean(cell)
        box = cell.getchannel("A").point(lambda v: 255 if v > kit.ALPHA_CUTOFF else 0).getbbox()
        if box is None:
            raise SystemExit("成品帧是空的")
        cells.append(cell)
        stats.append(
            {
                "index": len(stats),
                "source": frames[len(stats)].name,
                "bbox": [int(box[0]), int(box[1]), int(box[2]), int(box[3])],
                "h": int(box[3] - box[1]),
                "w": int(box[2] - box[0]),
                "bottom": int(box[3]),
                "cx": round((box[0] + box[2]) / 2, 1),
                "feetCx": round(
                    (float(measures[len(stats)].get("feetCx", measures[len(stats)]["cx"])) - left)
                    * scale
                    + draw_x,
                    1,
                ),
                "touchLeft": bool(box[0] <= 0),
                "touchRight": bool(box[2] >= frame_w),
                "touchTop": bool(box[1] <= 0),
                "touchBottom": bool(box[3] >= frame_h),
            }
        )
    placement = {
        "unionBox": [left, top, right, bottom],
        "unionW": union_w,
        "unionH": union_h,
        "scale": round(scale, 5),
        "scaledW": width,
        "scaledH": height,
        "drawX": draw_x,
        "drawY": draw_y,
        "anchorX": round(float(anchor), 1),
        "originX": round(float(anchor) / frame_w, 5),
        "widthLimited": width_limited,
        "scaleLimit": limit,
        "bodyHeight": round(body_h * scale, 1),
        "removedNoise": dropped,
    }
    return cells, placement, stats


def build_sheet(skill: str, frames_dir: Path, job: str, out: Path) -> dict[str, object]:
    meta = SKILLS[skill]
    role_id = meta["role"]
    role = ROLES[role_id]
    # 只认 f00…f09：sequence 抽帧目录里可能还留着上一轮 12 帧的 f10/f11。
    expected = {f"f{i:02d}.png" for i in range(FRAMES)}
    frames = sorted(p for p in frames_dir.glob("f*.png") if p.name in expected)
    if len(frames) != FRAMES:
        raise SystemExit(f"{skill}: 期望 {FRAMES} 帧，实际 {len(frames)}")
    cells, placement, stats = place_sheet(skill, frames)

    out.parent.mkdir(parents=True, exist_ok=True)
    sheet = Image.new("RGBA", (FRAME_W * len(cells), FRAME_H), (0, 0, 0, 0))
    for index, cell in enumerate(cells):
        sheet.alpha_composite(cell, (index * FRAME_W, 0))
    sheet.save(out, "WEBP", quality=92, method=6)

    heights = [int(s["h"]) for s in stats]
    bottoms = [int(s["bottom"]) for s in stats]
    centers = [float(s["cx"]) for s in stats]
    widths = [int(s["w"]) for s in stats]
    result = {
        "skill": skill,
        "role": role_id,
        "roleLabel": role["label"],
        "label": meta["label"],
        "jobId": job,
        "file": str(out.relative_to(ROOT)),
        "frames": len(cells),
        "frameCount": len(cells),
        "frameWidth": FRAME_W,
        "frameHeight": FRAME_H,
        "frameMs": 55,
        "hitFrame": meta["hitFrame"],
        "originX": placement["originX"],
        "anchorX": placement["anchorX"],
        "sheet": [sheet.width, sheet.height],
        "baseline": {
            "figureHeight": FIGURE_H,
            "bottom": FIGURE_BOTTOM,
            "feetCenterX": role["feetCx"],
            "sourceCenterX": role["centerX"],
            "maxFigureWidth": MAX_FIGURE_W,
        },
        "placement": placement,
        "measured": {
            "bodyHeight": placement["bodyHeight"],
            "figureHMin": min(heights),
            "figureHMax": max(heights),
            "bottomMin": min(bottoms),
            "bottomMax": max(bottoms),
            "widthMin": min(widths),
            "widthMax": max(widths),
            "centerXMin": round(min(centers), 1),
            "centerXMax": round(max(centers), 1),
            "centerXDrift": round(max(centers) - min(centers), 1),
            "feetCxMin": round(min(float(s["feetCx"]) for s in stats), 1),
            "feetCxMax": round(max(float(s["feetCx"]) for s in stats), 1),
            "touchEdges": sorted(
                {
                    edge
                    for s in stats
                    for edge in ("touchLeft", "touchRight", "touchTop", "touchBottom")
                    if s[edge]
                }
            ),
        },
        "cells": stats,
        "generatedAt": datetime.now().astimezone().isoformat(timespec="seconds"),
        "sourceFrames": [str(p) for p in frames],
    }
    fragment = Path("/tmp") / f"eunuch-guard-attack-{skill}.json"
    fragment.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n")

    print(
        f"[sheet] {skill} {len(cells)}f → {out.name} {sheet.width}×{sheet.height}"
        f" · 高 {min(heights)}–{max(heights)} · 底边 {min(bottoms)}–{max(bottoms)}"
        f" · 宽 {min(widths)}–{max(widths)} · 中心 {min(centers):.0f}–{max(centers):.0f}"
        f" · 身体 {placement['bodyHeight']} · originX {placement['originX']} · 缩放 {placement['scale']}"
        f" [{placement['scaleLimit']}]"
        f" (union {placement['unionW']}×{placement['unionH']})"
        + ("（宽受限：身高被压）" if placement["widthLimited"] else "")
        + (f" · 贴边 {result['measured']['touchEdges']}" if result["measured"]["touchEdges"] else ""),
        flush=True,
    )
    return result


# --------------------------------------------------------------- 联络表 / manifest


def write_contact(parts: list[dict[str, object]], out: Path, zoom: int = 1) -> None:
    """4 条 × 10 帧联络表：每条一行，标 f00…f09 + 脚底基准线 + originX 锚线。"""
    pad, label_h, gap = 10, 18, 14
    cell_w, cell_h = FRAME_W * zoom, FRAME_H * zoom
    cols = max(len(part["cells"]) for part in parts)
    width = pad * 2 + cell_w * cols
    row_h = label_h + cell_h + gap
    height = pad * 2 + row_h * len(parts) + 30
    board = Image.new("RGBA", (width, height), (18, 20, 28, 255))
    draw = ImageDraw.Draw(board)
    font = kit.font(12)
    small = kit.font(10)
    draw.text(
        (pad, 4),
        f"慈宁宫 / 御膳房 · 太监 & 金吾卫 左向攻击 4×{cols}f · {FRAME_W}×{FRAME_H} · 底边 394（绿线）/ originX 锚线（蓝线）/ ★=hitFrame",
        font=font,
        fill=(200, 208, 224, 255),
    )
    for row, part in enumerate(parts):
        sheet = Image.open(ROOT / part["file"]).convert("RGBA")
        m = part["measured"]
        y0 = pad + 30 + row * row_h
        draw.text(
            (pad, y0),
            f"{part['roleLabel']} {part['skill']} / {part['label']} · {part['jobId']} · 高 {m['figureHMin']}–{m['figureHMax']}"
            f" · 底边 {m['bottomMin']}–{m['bottomMax']} · 脚底x {m['feetCxMin']}–{m['feetCxMax']}"
            f" · originX {part.get('originX')} · hit f{part['hitFrame']:02d}",
            font=font,
            fill=(170, 210, 180, 255),
        )
        anchor = round(float(part.get("anchorX", part["baseline"]["sourceCenterX"])) * zoom)
        for index in range(len(part["cells"])):
            cell = sheet.crop((index * FRAME_W, 0, (index + 1) * FRAME_W, FRAME_H))
            if zoom != 1:
                cell = cell.resize((cell_w, cell_h), Image.LANCZOS)
            x = pad + index * cell_w
            y = y0 + label_h
            board.alpha_composite(cell, (x, y))
            foot = y + round(FIGURE_BOTTOM * zoom)
            draw.line((x, foot, x + cell_w, foot), fill=(90, 220, 140, 130))
            draw.line(
                (x + anchor, y, x + anchor, y + cell_h),
                fill=(90, 140, 220, 90),
            )
            mark = "★" if index == part["hitFrame"] else ""
            draw.text(
                (x + 2, y - label_h + 3),
                f"f{index:02d}{mark} h={part['cells'][index]['h']}",
                font=small,
                fill=(240, 210, 120, 255) if mark else (200, 206, 220, 255),
            )
    out.parent.mkdir(parents=True, exist_ok=True)
    board.convert("RGB").save(out, "PNG", optimize=True)
    print(f"[contact] → {out} {board.width}×{board.height}")


def build_manifest(parts: list[dict[str, object]], contact: Path, out: Path) -> None:
    payload = {
        "characters": [
            {"id": "eunuch", "label": "太监·幻影", "sharedWith": "御膳房太监·幻影 / 慈宁宫掌花太监与巡逻太监"},
            {"id": "guard", "label": "金吾卫（矿工伪造）", "sharedWith": "御膳房禁军·幻影 / 慈宁宫金吾卫"},
        ],
        "facing": "left（游戏内右向由代码镜像；镜像时按 originX 翻转，脚底/身体位置不变）",
        "canvas": {
            "frameCount": FRAMES,
            "frameWidth": FRAME_W,
            "frameHeight": FRAME_H,
            "frameMs": 55,
            "sheetWidth": FRAME_W * FRAMES,
        },
        "baseline": {
            "figureHeight": FIGURE_H,
            "bottom": FIGURE_BOTTOM,
            "roles": {
                role_id: {
                    "source": str(role["static"].relative_to(ROOT)),
                    "sourceCenterX": role["centerX"],
                    "feetCenterX": role["feetCx"],
                }
                for role_id, role in ROLES.items()
            },
        },
        "scaling": {
            "rule": "全片一个系数：首帧站定姿势的 alpha bbox 高 → 371；拂尘举过头 / 冲撞压低时，"
            "并集整体挤进 400×400（底边 394、四周至少 1px），实在装不下才整体等比缩小",
            "firstFrame": {
                "note": "太监两条共用 eunuch_left.png、金吾卫两条共用 guard_left.png，各自合成到纯绿 #00FF00 的 3:4 画布"
                "（1080×1440，人物高 780 / 脚底 1160），由 `first-frame` 子命令生成，不进仓库",
                "generator": "python3 tools/make-eunuch-guard-attack.py first-frame --skill <eunuch.sweep|eunuch.oil|guard.sweep|guard.oil> --out <png>",
            },
        },
        "contact": str(contact.relative_to(ROOT)),
        "animations": [
            {
                key: part[key]
                for key in (
                    "skill",
                    "role",
                    "roleLabel",
                    "label",
                    "jobId",
                    "file",
                    "frames",
                    "frameCount",
                    "frameWidth",
                    "frameHeight",
                    "frameMs",
                    "hitFrame",
                    "originX",
                    "anchorX",
                    "sheet",
                    "baseline",
                    "placement",
                    "measured",
                    "cells",
                    "generatedAt",
                )
                if key in part
            }
            for part in parts
        ],
        "generatedAt": datetime.now().astimezone().isoformat(timespec="seconds"),
    }
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n")
    print(f"[manifest] → {out.relative_to(ROOT)}")


def verify_assets(manifest_path: Path) -> dict[str, object]:
    """只读复验成品 WebP：尺寸/帧数/元数据/每帧留白/边缘 alpha/绿边 despill。

    返回可 JSON 序列化的检查摘要；有失败时 CLI 以非零退出。
    """
    payload = json.loads(manifest_path.read_text())
    failures: list[str] = []
    checked: list[dict[str, object]] = []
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
        if frame_w != FRAME_W or frame_h != FRAME_H:
            failures.append(f"{skill}: frame {frame_w}x{frame_h} != {FRAME_W}x{FRAME_H}")
        if rgba.shape[:2] != (frame_h, frame_w * count):
            failures.append(f"{skill}: sheet {rgba.shape[1]}x{rgba.shape[0]} != {frame_w * count}x{frame_h}")
        if frame_w * count >= 4096:
            failures.append(f"{skill}: sheet width {frame_w * count} >= 4096")
        if count != FRAMES or int(part.get("frameMs", 0)) != 55:
            failures.append(f"{skill}: frames/frameMs mismatch")
        hit = int(part.get("hitFrame", -1))
        if not 0 <= hit < count:
            failures.append(f"{skill}: hitFrame {hit} out of range")
        origin = float(part.get("originX", 0))
        if not 0 < origin < 1:
            failures.append(f"{skill}: originX {origin} out of range")

        heights: list[int] = []
        bottoms: list[int] = []
        widths: list[int] = []
        margins: list[int] = []
        border_max = 0
        for index in range(count):
            cell = rgba[:, index * frame_w:(index + 1) * frame_w, :]
            border = np.concatenate([cell[0, :, 3], cell[-1, :, 3], cell[:, 0, 3], cell[:, -1, 3]])
            border_max = max(border_max, int(border.max()))
            ys, xs = np.where(cell[..., 3] > 40)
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

        # 半透明轮廓的剩余绿度（despill 后）：p95 <= 25，>32 的像素低于 0.2%。
        semi = (rgba[..., 3] >= 1) & (rgba[..., 3] <= 128)
        rgb = rgba[..., :3][semi].astype(np.int16)
        greenness = rgb[:, 1] - np.maximum(rgb[:, 0], rgb[:, 2])
        green_p95 = float(np.percentile(greenness, 95)) if len(greenness) else 0.0
        green_max = int(greenness.max()) if len(greenness) else 0
        green_hot_frac = float(np.mean(greenness > 32)) if len(greenness) else 0.0
        if green_p95 > 25 or green_hot_frac > 0.002:
            failures.append(f"{skill}: green fringe residual p95={green_p95:.1f} max={green_max} hot={green_hot_frac:.4f}")

        # 首帧站定高 ≈ 371（WebP 有损 alpha 允许 ±2）；动作帧的蹲/冲姿态可自然变低，但不应整体缩小。
        if heights and not 369 <= heights[0] <= 373:
            failures.append(f"{skill}: first-frame standing height {heights[0]} not ~371")
        if heights and min(heights) < 330:
            failures.append(f"{skill}: minimum figure height {min(heights)} < 330 (over-shrunk)")
        if part.get("placement", {}).get("scaleLimit") != "figure":
            failures.append(f"{skill}: scaleLimit {part.get('placement', {}).get('scaleLimit')} != figure")

        measured = part.get("measured", {})
        manifest_ok = (
            measured.get("figureHMin") == min(heights)
            and measured.get("figureHMax") == max(heights)
            and measured.get("bottomMin") == min(bottoms)
            and measured.get("bottomMax") == max(bottoms)
        )
        if not manifest_ok:
            # 有损 WebP 解码后阈值 bbox 可能移动 1px，只记录不判失败。
            pass
        checked.append(
            {
                "skill": skill,
                "jobId": part.get("jobId"),
                "format": fmt,
                "mode": mode,
                "sheet": [rgba.shape[1], rgba.shape[0]],
                "frames": count,
                "frameSize": [frame_w, frame_h],
                "hitFrame": hit,
                "originX": origin,
                "standingHeight": heights[0] if heights else None,
                "figureHeightRange": [min(heights), max(heights)] if heights else None,
                "bottomRange": [min(bottoms), max(bottoms)] if bottoms else None,
                "widthRange": [min(widths), max(widths)] if widths else None,
                "minFrameMarginPx": min(margins) if margins else None,
                "outerBorderAlphaMax": border_max,
                "semiAlphaGreenP95": round(green_p95, 1),
                "semiAlphaGreenMax": green_max,
                "semiGreenHotFraction": round(green_hot_frac, 5),
                "manifestRangesMatchSavedWebp": manifest_ok,
                "bytes": file.stat().st_size,
            }
        )
    return {"ok": not failures, "failures": failures, "animations": checked}


def main() -> None:
    parser = argparse.ArgumentParser(description="太监 / 金吾卫四技能攻击序列帧：首帧 / 合图 / manifest")
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_first = sub.add_parser("first-frame", help="透明静态图 → 3:4 纯绿首帧画布")
    p_first.add_argument("--skill", required=True, choices=sorted(SKILLS))
    p_first.add_argument("--out", type=Path, required=True)

    p_sheet = sub.add_parser("sheet", help="10 帧 → 400×400 横排 WebP")
    p_sheet.add_argument("--skill", required=True, choices=sorted(SKILLS))
    p_sheet.add_argument("--frames-dir", type=Path, required=True)
    p_sheet.add_argument("--job", required=True)
    p_sheet.add_argument("--out", type=Path, required=True)

    p_manifest = sub.add_parser("manifest", help="合并四条结果 + 联络表")
    p_manifest.add_argument("--contact", type=Path, required=True)
    p_manifest.add_argument("--out", type=Path, required=True)

    p_verify = sub.add_parser("verify", help="只读复验成品 WebP（尺寸/边缘 alpha/绿边/身高）")
    p_verify.add_argument("--manifest", type=Path, default=ASSET_DIR / "eunuch-guard-attack-manifest.json")

    args = parser.parse_args()

    if args.cmd == "first-frame":
        build_first_frame(args.skill, args.out.expanduser().resolve())
        return

    if args.cmd == "sheet":
        build_sheet(
            args.skill,
            args.frames_dir.expanduser().resolve(),
            args.job,
            args.out.expanduser().resolve(),
        )
        return

    if args.cmd == "verify":
        result = verify_assets(args.manifest.expanduser().resolve())
        print(json.dumps(result, ensure_ascii=False, indent=2))
        if not result["ok"]:
            raise SystemExit(1)
        return

    parts = []
    for skill in SKILLS:
        fragment = Path("/tmp") / f"eunuch-guard-attack-{skill}.json"
        if not fragment.exists():
            raise SystemExit(f"缺少 {skill} 的合成结果：先跑 sheet --skill {skill}")
        parts.append(json.loads(fragment.read_text()))
    contact = args.contact.expanduser().resolve()
    write_contact(parts, contact)
    build_manifest(parts, contact, args.out.expanduser().resolve())


if __name__ == "__main__":
    main()
