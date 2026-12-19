#!/usr/bin/env python3
"""御膳房/慈宁宫行走 sheet 工具的共享几何与抠像逻辑。

2026-12-19 金吾卫修复时抽出：`make-kitchen-walk20.py`（老麦重切）与
`rebuild-guard-walk.py`（金吾卫重抽）共用同一套抠像、周期搜索、头心锚定与
刚性体宽量法；`repair-kitchen-walk-assets.py` 也从这里取 `body_width`/`torso_width`，
避免「检查用一个口径、生成用另一个口径」。

三条硬约定（AGENTS §46 / docs/ASSET-PIPELINE.md「行走 sheet」）：
- 三处 `body_width` 口径唯一：内容上 5%–30% 的 11 行、alpha>128 行宽的中位数；
- `torso_width` 口径唯一：内容 25%–62% 高度带的最大行宽（alpha>128）；
- 视频解码默认 `scale=768:768` 仅供 `make-kitchen-walk20.py` 历史复现；
  新工具必须 `preserve_aspect=True`（`scale=768:-2`）。注意：1440×1920 的 3:4 视频
  塞进 768×768 会把横向相对纵向**拉宽 4/3**（人物变胖），不是压扁；
  旧工具再按 bbox 宽压回静态宽时才会把身体压瘦（金吾卫 right 事故的两层原因）。
"""
from __future__ import annotations

import shutil
import subprocess
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

FRAME_H = 400
FIGURE_BOTTOM = 394
ALPHA_CUTOFF = 60
EDGE_IGNORE = 4
KEY_LOW = 14.0
KEY_HIGH = 80.0
DESPILL = 0.65
WORK_SIZE = 768
#: 步态周期搜索范围（24fps：0.8–1.5 秒）。
LAG_RANGE = range(19, 37)
#: 刚性体宽带（alpha>128 行宽中位数）与躯干带（最大行宽）——全仓唯一口径。
BODY_BAND = (0.05, 0.075, 0.10, 0.125, 0.15, 0.175, 0.20, 0.225, 0.25, 0.275, 0.30)
TORSO_BAND = tuple(0.25 + 0.37 * i / 19 for i in range(20))


# ---------------------------------------------------------------- 抠像


def load_frames(video: Path, workdir: Path, *, preserve_aspect: bool = False) -> list[Path]:
    """ffmpeg 解码视频为 PNG 序列。

    `preserve_aspect=False` 保留历史行为（`scale=768:768`）——老麦 2026-12-09 的成品
    就是它产出的，改默认值会让旧工具结果漂移。
    新工具必须传 `preserve_aspect=True`：`scale=768:-2`（1440×1920 → 768×1024）。
    """
    target = workdir / "src"
    if target.exists():
        shutil.rmtree(target)
    target.mkdir(parents=True)
    scale = f"scale={WORK_SIZE}:-2" if preserve_aspect else f"scale={WORK_SIZE}:{WORK_SIZE}"
    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error", "-i", str(video), "-vf", scale, str(target / "f%03d.png")],
        check=True,
    )
    return sorted(target.glob("f*.png"))


def despill_edges(rgba: np.ndarray, max_dist: int = 4) -> np.ndarray:
    alpha = rgba[..., 3]
    solid = alpha >= 200
    if not solid.any():
        return rgba
    height, width = solid.shape
    color = np.zeros((height, width, 3), dtype=np.int16)
    dist = np.full((height, width), 255, dtype=np.int16)
    queue: list[tuple[int, int]] = []
    for y, x in zip(*np.nonzero(solid)):
        dist[y, x] = 0
        color[y, x] = rgba[y, x, :3]
        queue.append((int(x), int(y)))
    head = 0
    while head < len(queue):
        x, y = queue[head]
        head += 1
        distance = int(dist[y, x])
        if distance >= max_dist:
            continue
        current = color[y, x]
        for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            if 0 <= nx < width and 0 <= ny < height and dist[ny, nx] > distance + 1:
                dist[ny, nx] = distance + 1
                color[ny, nx] = current
                queue.append((nx, ny))
    out = rgba.copy()
    edge = (alpha > 0) & (alpha < 200)
    out[edge, :3] = color[edge]
    out[edge & (dist > max_dist), 3] = 0
    return out


def key_frame_raw(path: Path) -> np.ndarray:
    """抠像但不做 BFS despill（alpha 与颜色初步去绿）。

    周期搜索要看 124 帧，逐帧做纯 Python BFS despill 太慢；先只做 numpy 软键，
    选中 20 帧后再 `despill_edges()`（与 `make-kitchen-walk20.py` 历史结果等价）。
    """
    rgb = np.asarray(Image.open(path).convert("RGB"), dtype=np.float32)
    corners = np.concatenate(
        [
            rgb[:6, :6].reshape(-1, 3),
            rgb[:6, -6:].reshape(-1, 3),
            rgb[-6:, :6].reshape(-1, 3),
            rgb[-6:, -6:].reshape(-1, 3),
        ]
    )
    bg = np.median(corners, axis=0)
    is_green = bool(bg[1] - max(bg[0], bg[2]) > 40)
    working = rgb.copy()
    r, g, b = working[..., 0], working[..., 1], working[..., 2]
    if is_green:
        greenness = g - np.maximum(r, b)
        alpha = np.clip((KEY_HIGH - greenness) / (KEY_HIGH - KEY_LOW) * 255.0, 0, 255)
        working[..., 1] = np.clip(g - np.clip(greenness, 0, None) * DESPILL, 0, 255)
    else:
        dist = np.sqrt(((rgb - bg) ** 2).sum(axis=-1))
        tmp = Image.fromarray(rgb.astype(np.uint8)).copy()
        ImageDraw.floodfill(tmp, (1, 1), (255, 0, 255), thresh=26)
        filled = np.asarray(tmp).astype(int)
        bgmask = (filled[..., 0] > 250) & (filled[..., 1] < 6) & (filled[..., 2] > 250)
        alpha = np.where(bgmask, 0.0, 255.0)
        fringe = (~bgmask) & (dist < 34)
        alpha[fringe] = np.clip((dist[fringe] - 26.0) / 8.0 * 255.0, 0, 255)
    return np.dstack([working, alpha]).astype(np.uint8)


def key_frame(path: Path) -> np.ndarray:
    """抠像 + 最近实心像素 despill（旧接口，保留给 `make-kitchen-walk20.py`）。"""
    return despill_edges(key_frame_raw(path))


# ---------------------------------------------------------------- 版式


def content_bbox(alpha: np.ndarray) -> tuple[int, int, int, int] | None:
    work = alpha.copy()
    work[:EDGE_IGNORE] = 0
    work[-EDGE_IGNORE:] = 0
    work[:, :EDGE_IGNORE] = 0
    work[:, -EDGE_IGNORE:] = 0
    ys, xs = np.where(work > ALPHA_CUTOFF)
    if len(ys) < 100:
        return None
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1


def is_clipped(rgba: np.ndarray, margin: int = 2) -> bool:
    alpha = rgba[..., 3]
    return bool((alpha[:, :margin] > ALPHA_CUTOFF).any() or (alpha[:, -margin:] > ALPHA_CUTOFF).any())


def head_center_x(rgba: np.ndarray) -> float | None:
    box = content_bbox(rgba[..., 3])
    if box is None:
        return None
    x0, y0, x1, y1 = box
    band = int((y1 - y0) * 0.18)
    strip = rgba[y0 : y0 + band, :, 3] > ALPHA_CUTOFF
    xs = np.where(strip)[1]
    if len(xs) == 0:
        return None
    return float(xs.min() + xs.max()) / 2.0


def thumb(rgba: np.ndarray) -> np.ndarray | None:
    box = content_bbox(rgba[..., 3])
    if box is None:
        return None
    crop = Image.fromarray(rgba).crop(box).resize((64, 96), Image.LANCZOS)
    return np.asarray(crop.convert("L"), dtype=np.float32)


def find_cycle(thumbs: list[np.ndarray | None], usable: list[bool]) -> tuple[int, int, float]:
    best: tuple[float, int, int] | None = None
    for lag in LAG_RANGE:
        for start in range(0, len(thumbs) - lag):
            if not all(usable[start : start + lag + 1]):
                continue
            a, b = thumbs[start], thumbs[start + lag]
            if a is None or b is None:
                continue
            score = float(np.abs(a - b).mean())
            if best is None or score < best[0]:
                best = (score, start, lag)
    if best is None:
        print("  [warn] 找不到完整窗口，退回全区间")
        for lag in LAG_RANGE:
            for start in range(0, len(thumbs) - lag):
                a, b = thumbs[start], thumbs[start + lag]
                if a is None or b is None:
                    continue
                score = float(np.abs(a - b).mean())
                if best is None or score < best[0]:
                    best = (score, start, lag)
    if best is None:
        return 0, max(1, len(thumbs) // 3), float("nan")
    return best[1], best[2], best[0]


def periodic_pose_picks(start: int, lag: int, total: int, frames: int = 20) -> list[int]:
    """在一条步态周期里等距取 `frames` 帧（闭区间首尾都取，不取终点下一帧）。"""
    picks = [start + round(i * lag / frames) for i in range(frames)]
    return [min(total - 1, max(0, index)) for index in picks]


# ---------------------------------------------------------------- 量法（唯一口径）


def bbox128(alpha: np.ndarray) -> tuple[int, int, int, int] | None:
    """alpha>128 的内容外框（x0, y0, x1, y1）。全仓 body_width/torso_width/比例检查唯一一份。"""
    ys, xs = np.where(alpha > 128)
    if len(xs) == 0:
        return None
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1


def body_width(alpha: np.ndarray) -> int | None:
    """「人体宽度」＝头肩带（内容上 5%–30%）逐行宽度的**中位数**（alpha>128）。

    与历史口径逐位一致；头肩带是刚性锚，姿势摆动（甩臂/跨步）不带它，
    横向压扁/逐帧缩放才会变。头部整段缺失（该带内没有 alpha>128 的行）时返回 None，
    调用方（`sheet_ratio_metrics`）会把这一帧按原帧号判异常，绝不静默跳过。
    """
    box = bbox128(alpha)
    if box is None:
        return None
    _, y0, _, y1 = box
    height = y1 - y0
    rows: list[int] = []
    for frac in BODY_BAND:
        row = alpha[min(y1 - 1, y0 + int(frac * (height - 1)))]
        xs = np.where(row > 128)[0]
        if len(xs):
            rows.append(int(xs.max() - xs.min() + 1))
    if not rows:
        return None
    rows.sort()
    return rows[len(rows) // 2]


def torso_width(alpha: np.ndarray) -> int | None:
    """躯干宽＝内容 25%–62% 高度带的最大行宽（alpha>128）。

    比 `body_width` 更受甩臂影响（自然摆动可达 ±30%，不能做逐帧硬阈值），
    但中位数能抓「整向被横向压瘦 / 拉宽」；检查端只对中位数设带，不对单帧硬卡。
    该带内无 alpha>128 行时返回 None（同样按帧异常处理）。
    """
    box = bbox128(alpha)
    if box is None:
        return None
    _, y0, _, y1 = box
    height = y1 - y0
    best = 0
    for frac in TORSO_BAND:
        row = alpha[min(y1 - 1, y0 + int(frac * (height - 1)))]
        xs = np.where(row > 128)[0]
        if len(xs):
            best = max(best, int(xs.max() - xs.min() + 1))
    return best or None


# ---------------------------------------------------------------- 比例护栏（唯一真值：生成端与检查端共用）

#: 运行时等比折算后的走/站刚性体宽比（走样不许比站样瘦 >12%，也不许胖过 25%）。
BODY_WIDTH_RATIO_MIN = 0.88
BODY_WIDTH_RATIO_MAX = 1.25
#: 躯干（中位数）走/站比：下界抓整向压瘦，上界容下太监历史按头宽加宽（1.353）。
TORSO_RATIO_MIN = 0.76
TORSO_RATIO_MAX = 1.45
#: 逐帧单独折算的体宽比（比中位数带略宽容纳摆臂；单帧被压到 0.8 必红）。
FRAME_WIDTH_RATIO_MIN = 0.86
FRAME_WIDTH_RATIO_MAX = 1.25
#: 帧间头肩带/身高波动上限（与旧 bodyWidthDev/bodyHeightDev 同口径）。
FRAME_DEV_MAX = 0.12
#: 每帧脚底相对参考底线 394 的容差（像素）与内容最小留白。
FOOT_TOL = 2
MIN_MARGIN = 1

#: 给 JSON / 测试自描述的阈值表。
PROPORTION_THRESHOLDS = {
    "bodyWidthRatio": [BODY_WIDTH_RATIO_MIN, BODY_WIDTH_RATIO_MAX],
    "torsoRatio": [TORSO_RATIO_MIN, TORSO_RATIO_MAX],
    "frameWidthRatio": [FRAME_WIDTH_RATIO_MIN, FRAME_WIDTH_RATIO_MAX],
    "frameDevMax": FRAME_DEV_MAX,
    "footBottom": FIGURE_BOTTOM,
    "footTolerance": FOOT_TOL,
    "minMargin": MIN_MARGIN,
}


def sheet_ratio_metrics(
    still_alpha: np.ndarray,
    frame_alphas: list[np.ndarray],
    frame_w: int,
    frame_h: int = FRAME_H,
    foot_bottom: int = FIGURE_BOTTOM,
) -> dict:
    """走/站比例 + 逐帧异常 + 脚底/留白的统一度量（`repair-kitchen-walk-assets.py` 与
    `rebuild-guard-walk.py` 共用，不再各写一套阈值/公式）。

    `frame_alphas`：每帧的 alpha（int16/uint8 均可），长度应等于 FRAME_COUNT。
    全部以运行时等比折算后的口径给比率：`walkBW × stillH / (walkH × stillBW)`。
    """
    still_box = bbox128(still_alpha)
    if still_box is None:
        raise ValueError("静态图 alpha 为空")
    still_h = still_box[3] - still_box[1]
    still_bw = int(body_width(still_alpha) or 0)
    still_tw = int(torso_width(still_alpha) or 0)

    frames: list[dict] = []
    missing: list[int] = []
    for index, alpha in enumerate(frame_alphas):
        a = alpha.astype(np.int16)
        box = bbox128(a)
        if box is None:
            missing.append(index)
            continue
        x0, y0, x1, y1 = box
        frames.append(
            {
                "index": index,
                "w": x1 - x0,
                "h": y1 - y0,
                "bottom": y1,
                "margin": int(min(x0, frame_w - x1)),
                "bodyWidth": body_width(a),
                "torsoWidth": torso_width(a),
            }
        )
    # 刚性带/躯干量不到的帧（例如单帧头部整段缺失导致 5%–30% 带没有实心行）：
    # 不能用 `if f["bodyWidth"]` 过滤后继续算——那样 frame_ratios 下标会错位、该帧被静默跳过。
    # 这里显式记录 invalidBandFrames，并只在有效帧上取中位数；逐帧越界列表保留原帧号并包含这些帧。
    invalid_band_frames = [
        f["index"] for f in frames if f["bodyWidth"] is None or f["torsoWidth"] is None
    ]
    valid = [f for f in frames if f["bodyWidth"] is not None and f["torsoWidth"] is not None]
    bws = [int(f["bodyWidth"]) for f in valid]
    tws = [int(f["torsoWidth"]) for f in valid]
    hs = [f["h"] for f in frames]
    bottoms = [f["bottom"] for f in frames]
    margins = [f["margin"] for f in frames]
    walk_h = int(np.median(hs)) if hs else 0
    walk_bw = float(np.median(bws)) if bws else 0.0
    walk_tw = float(np.median(tws)) if tws else 0.0
    width_ratio = walk_bw * still_h / (walk_h * still_bw) if still_bw and walk_h and bws else None
    torso_ratio = walk_tw * still_h / (walk_h * still_tw) if still_tw and walk_h and tws else None
    # frame_ratios 与 frames 一一对应（长度 = 有 bbox 的帧数，None 表示刚性带量不到）
    frame_ratios: list[float | None] = []
    for f in frames:
        bw = f["bodyWidth"]
        frame_ratios.append(None if (bw is None or not still_bw or not walk_h) else bw * still_h / (walk_h * still_bw))
    frame_out_of_band = sorted(
        set(missing)
        | {
            f["index"] for f, r in zip(frames, frame_ratios)
            if r is None or r < FRAME_WIDTH_RATIO_MIN or r > FRAME_WIDTH_RATIO_MAX
        }
    )
    valid_ratios = [r for r in frame_ratios if r is not None]
    body_dev_max = max((abs(bw - walk_bw) / walk_bw for bw in bws), default=0.0) if walk_bw else 0.0
    height_dev_max = max((abs(h - walk_h) / walk_h for h in hs), default=0.0) if walk_h else 0.0
    foot_out_of_band = [f["index"] for f in frames if abs(f["bottom"] - foot_bottom) > FOOT_TOL]
    margin_out_of_band = [f["index"] for f in frames if f["margin"] < MIN_MARGIN]
    return {
        "frameCount": len(frame_alphas),
        "frameWidth": frame_w,
        "frameHeight": frame_h,
        "footBottomTarget": foot_bottom,
        "missingFrames": missing,
        "invalidBandFrames": invalid_band_frames,
        "stillHeight": still_h,
        "stillBodyWidth": still_bw,
        "stillTorsoWidth": still_tw,
        "walkHeight": walk_h,
        "walkHeightMin": min(hs) if hs else 0,
        "walkHeightMax": max(hs) if hs else 0,
        "walkBodyWidth": round(walk_bw, 2),
        "walkTorsoWidth": round(walk_tw, 2),
        "widthRatio": round(width_ratio, 4) if width_ratio is not None else None,
        "torsoRatio": round(torso_ratio, 4) if torso_ratio is not None else None,
        "heightDev": round(abs(walk_h - still_h) / still_h, 4) if still_h and walk_h else None,
        "frameWidthRatioMin": round(min(valid_ratios), 4) if valid_ratios else None,
        "frameWidthRatioMax": round(max(valid_ratios), 4) if valid_ratios else None,
        "frameWidthOutOfBand": frame_out_of_band,
        "frameBodyWidthDevMax": round(body_dev_max, 4),
        "frameHeightDevMax": round(height_dev_max, 4),
        "footBottomMin": min(bottoms) if bottoms else None,
        "footBottomMax": max(bottoms) if bottoms else None,
        "footOutOfBand": foot_out_of_band,
        "minMargin": min(margins) if margins else None,
        "marginOutOfBand": margin_out_of_band,
    }


def ratio_violations(slug: str, direction: str, m: dict) -> list[str]:
    """把 `sheet_ratio_metrics()` 翻成违规列表；五个角色一视同仁、任何时候都是 violation。

    `repair-kitchen-walk-assets.py`（检查端）与 `rebuild-guard-walk.py`（生成端写前自检 / 负例）
    调同一份函数——阈值与文案只有这一处。
    """
    problems: list[str] = []
    if m.get("missingFrames"):
        problems.append(f"{slug}_{direction}: 空帧 {m['missingFrames']}")
    invalid_band = m.get("invalidBandFrames") or []
    if invalid_band:
        problems.append(f"{slug}_{direction}: 刚性带/躯干量不到（缺头/缺躯干）的帧 {invalid_band}")
    ratio = m.get("widthRatio")
    if ratio is None:
        problems.append(f"{slug}_{direction}: 无法计算走/站头肩带比（静态或走帧刚性带缺失）")
    elif not (BODY_WIDTH_RATIO_MIN <= ratio <= BODY_WIDTH_RATIO_MAX):
        problems.append(
            f"{slug}_{direction}: 走/站头肩带比 {ratio:.3f} 超出 [{BODY_WIDTH_RATIO_MIN}, {BODY_WIDTH_RATIO_MAX}]"
            f"（走帧 {m.get('walkBodyWidth')} vs 静态 {m.get('stillBodyWidth')}，"
            f"高 {m.get('walkHeight')} vs {m.get('stillHeight')}）"
        )
    torso_ratio = m.get("torsoRatio")
    if torso_ratio is not None and not (TORSO_RATIO_MIN <= torso_ratio <= TORSO_RATIO_MAX):
        problems.append(
            f"{slug}_{direction}: 走/站躯干比 {torso_ratio:.3f} 超出 [{TORSO_RATIO_MIN}, {TORSO_RATIO_MAX}]"
            f"（走帧躯干 {m.get('walkTorsoWidth')} vs 静态 {m.get('stillTorsoWidth')}）"
        )
    bad_frames = m.get("frameWidthOutOfBand") or []
    if bad_frames:
        problems.append(
            f"{slug}_{direction}: 逐帧体宽比越界帧 {bad_frames}"
            f"（范围 {m.get('frameWidthRatioMin')}..{m.get('frameWidthRatioMax')}，"
            f"允许 [{FRAME_WIDTH_RATIO_MIN}, {FRAME_WIDTH_RATIO_MAX}]）"
        )
    if (m.get("frameBodyWidthDevMax") or 0) > FRAME_DEV_MAX:
        problems.append(
            f"{slug}_{direction}: 帧间人体宽度波动 {m['frameBodyWidthDevMax'] * 100:.1f}% > {FRAME_DEV_MAX * 100:.0f}%"
        )
    if (m.get("frameHeightDevMax") or 0) > FRAME_DEV_MAX:
        problems.append(
            f"{slug}_{direction}: 帧间身高波动 {m['frameHeightDevMax'] * 100:.1f}% > {FRAME_DEV_MAX * 100:.0f}%"
        )
    foot_bad = m.get("footOutOfBand") or []
    if foot_bad:
        problems.append(
            f"{slug}_{direction}: 脚底偏离 {FIGURE_BOTTOM} 的帧 {foot_bad}"
            f"（底边 {m.get('footBottomMin')}–{m.get('footBottomMax')}，容差 ±{FOOT_TOL}）"
        )
    return problems


def mirror_sheet_frames(sheet: Image.Image, frame_w: int, frame_h: int = FRAME_H, frames: int = 20) -> Image.Image:
    """逐帧水平镜像（整张翻转会把 20 帧顺序倒过来，禁止）。"""
    out = Image.new("RGBA", sheet.size, (0, 0, 0, 0))
    for index in range(frames):
        box = (index * frame_w, 0, (index + 1) * frame_w, frame_h)
        out.paste(sheet.crop(box).transpose(Image.FLIP_LEFT_RIGHT), (index * frame_w, 0))
    return out