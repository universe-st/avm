#!/usr/bin/env python3
"""慈宁宫美化素材切片：B 主景 + C 小品水岸 + A 材质图鉴（部分采用）。

输入（游戏素材大师原生 Alpha 2K 图，只读）：
  B: imxublcu3c851eb/out/img-00.png  2×2 主景（已通过）
  A: imxudh4o2ad6b81/out/img-00.png  4×4 材质图鉴（仅底排 5 块材质可用）
  C: imxudhdbg980c57/out/img-00.png  4×4 透明小品（已通过）

输出：
  assets-src/cining-polish/slices/*.png   源像素切片（供 compose-cining-map.py 读取）
  public/assets/img/map/ch01/cining/standees/*.webp   运行时贴片（RGBA，2× NEAREST 显示）
  .evidence/cining-polish/garden/slice-report.json    尺寸/透明/来源记录

全部确定性；只做裁切、去边噪、缩放、轻微锐化，不改变内容。

2026-12-20 邮件 272：海棠树（tree-bloom / tree-bare）旧切片窗口宽 940、右界卡在 936/894，
把原图完整的右侧树冠/花枝裁成一条竖直切边。现按「真实根脚中心 + 完整 alpha bbox + 两侧透明余量」
重切（见 TREE_* 常量与 build_tree_slice()），并断言源 bbox 不触窗口边、输出切片左右留透明列。
`python3 tools/slice-cining-materials.py --check [--json]` 只读复核已入库切片/运行时 webp
（含源图逐像素 alpha 完整性与探针重算，结果供 test/cining-visual-coherence.test.ts 读取）；
`--selftest` 用旧窗口参数反向证明护栏会报红。两者都不写文件。
"""
from __future__ import annotations

import json
import sys
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
GMM = Path.home() / ".dsh" / "game-material-master" / "image-jobs"
SRC = {
    "B": GMM / "imxublcu3c851eb" / "out" / "img-00.png",
    "A": GMM / "imxudh4o2ad6b81" / "out" / "img-00.png",
    "C": GMM / "imxudhdbg980c57" / "out" / "img-00.png",
}
SLICES = ROOT / "assets-src" / "cining-polish" / "slices"
OUT = ROOT / "public" / "assets" / "img" / "map" / "ch01" / "cining" / "standees"
REPORT = ROOT / ".evidence" / "cining-polish" / "garden" / "slice-report.json"
MAT_REFS = ROOT / ".evidence" / "cining-polish" / "garden" / "assets-src" / "mat-swatches"

# 运行时真正用到的 10 类立物（与 CINING_MAP_STANDEES 的唯一类型一致）。
# 半截檐 eave（2026-12-19）、残碑 stele（2026-12-20 邮件 258）与东院白石栏/望柱
# rail/post（2026-12-20 邮件 259）已按实机反馈移除；它们的源切片仅作历史存档，不再切、不再发布。
# lotus / petals 不发布独立立物贴片：petals 仍烘进底图，lotus 自 2026-12-20 邮件 268 起
# 由 compose-cining-map.py 烘进独立的 `water-deco-*.webp` 水面装饰层（运行时在锦鲤之上）。
# 其余 4 件（potted/hedge-corner/bank/rock-small）不切也不发布。
RUNTIME_SPRITES = {
    "tree-bloom", "tree-bare", "peony-main", "rockery", "lantern",
    "reeds", "hosta", "hedge-h", "peony-pink", "peony-white",
}
BAKED_ONLY_SPRITES = {"lotus", "petals"}

# C 图 4×4 行带（alpha>16 投影得到，单位：源图像素）
C_ROWS = [(53, 476), (573, 969), (1073, 1491), (1608, 1980)]
# C 每行四件；row3 首件花瓣堆被透明缝分成两簇，按整体范围手工并回
C_ITEM_BOXES = [
    # row 0
    ("lantern", (131, 53, 378, 476)),
    # row 1
    ("reeds", (50, 573, 447, 969)),
    ("hosta", (549, 626, 982, 929)),
    ("hedge-h", (1069, 670, 1488, 873)),
    # row 2
    ("lotus", (1574, 1116, 2006, 1448)),
    # row 3
    ("petals", (55, 1712, 455, 1886)),
    ("peony-pink", (558, 1618, 977, 1975)),
    ("peony-white", (1070, 1608, 1490, 1980)),
]

# A 底排 5 块材质（实际可用区，左闭右开；y 1490..1815）
A_MATS = [
    ("mat-gold-roof", (64, 1490, 424, 1815)),
    ("mat-dark-roof", (449, 1490, 814, 1815)),
    ("mat-red-wall", (841, 1490, 1208, 1815)),
    ("mat-carved-white", (1235, 1490, 1597, 1815)),
    ("mat-blue-slab", (1623, 1490, 1983, 1815)),
]


def alpha_cleanup(im: Image.Image, thresh: int = 10) -> Image.Image:
    """去低 alpha 边噪：alpha<thresh 归零并把透明像素 RGB 置黑，避免 NEAREST 渗色。"""
    a = np.array(im.convert("RGBA")).copy()
    low = a[..., 3] < thresh
    a[low] = 0
    return Image.fromarray(a, "RGBA")


def fit_height(im: Image.Image, target_h: int) -> Image.Image:
    w = max(1, int(round(im.width * target_h / im.height)))
    return im.resize((w, target_h), Image.LANCZOS)


def fit_width(im: Image.Image, target_w: int) -> Image.Image:
    h = max(1, int(round(im.height * target_w / im.width)))
    return im.resize((target_w, h), Image.LANCZOS)


def sharpen(im: Image.Image, percent: int = 55) -> Image.Image:
    # 只轻微提高边缘清晰度；alpha 通道保持不变
    rgb = im.convert("RGB").filter(ImageFilter.UnsharpMask(radius=1.0, percent=percent, threshold=2))
    out = rgb.convert("RGBA")
    out.putalpha(im.getchannel("A"))
    return out


def crop_centered_x(im: Image.Image, cx: int, y0: int, y1: int, width: int) -> Image.Image:
    """以 cx 为水平中心裁出 width 宽的区域；越界部分补透明（保持根脚居中）。"""
    x0 = int(round(cx - width / 2))
    canvas = Image.new("RGBA", (width, y1 - y0), (0, 0, 0, 0))
    left = max(0, x0)
    right = min(im.width, x0 + width)
    if right > left:
        part = im.crop((left, y0, right, min(im.height, y1)))
        canvas.paste(part, (left - x0, 0))
    return canvas


# ---------------------------------------------------------------------------
# 海棠树切片（2026-12-20 邮件 272）
# ---------------------------------------------------------------------------
# 源图 sheet-B 左上格=盛花树、右上格=枯枝树；两株树冠本来完整：alpha>16 bbox
#   盛花 x 56..967 / y 99..950，枯枝（格内局部坐标）x 60..959 / y 110..945。
# 旧窗口（宽 940、cx 466 / 424）的右界
# 落在 936 / 894，把 x 936..967 / 894..959 的右侧花枝裁成竖直切边。
# 现在按「真实根脚中心 + 完整 alpha bbox + 两侧透明余量」重切：
#   - 根脚中心 = 近地树干（y 800..850）每行最长实心横段（>60px）中点的中位数：
#     盛花 460、枯枝 452（旧枯枝 424 偏左 28px，翻转后根脚并不在锚点上）；
#   - 窗口宽 1080（两株同宽）：根脚居中，左右越出源格的部分由 crop_centered_x 补透明；
#   - 纵向沿用原基线：盛花 y 82..938、枯枝 y 92..938（只裁掉 y>=938 的泥地/落瓣/地影）；
#   - 断言：源 bbox 完整落在窗口内且左右各留 >=24 源px 透明余量；输出切片左右各留
#     >=8 整列完全透明（alpha==0），主体不再触边。
TREE_OUTPUT_H = 304
TREE_CROP_WIDTH = 1080
TREE_MIN_SIDE_MARGIN_SRC = 24
TREE_MIN_EDGE_MARGIN_OUT = 8
TREE_SPECS = {
    # box 为 sheet-B 2048×2048 内的格；col/row/flip 与 ch01-cining.ts CINING_TREES 及
    # compose-cining-map.py 5g 的 add_standee() 摆放一致（仅用于 --check 重算探针）。
    "tree-bloom": {"box": (0, 0, 1024, 1024), "y0": 82, "y1": 938, "col": 8, "row": 54, "flip": False, "old_right": 936},
    "tree-bare": {"box": (1024, 0, 2048, 1024), "y0": 92, "y1": 938, "col": 43, "row": 56, "flip": True, "old_right": 894},
}


def alpha_bbox(im: Image.Image, thresh: int = 16) -> tuple[int, int, int, int]:
    """alpha > thresh 的内容包围盒 (x0, y0, x1, y1)，右/下为闭区间。"""
    a = np.array(im.convert("RGBA"))[..., 3]
    ys, xs = np.where(a > thresh)
    if xs.size == 0:
        raise ValueError("alpha_bbox: 空图")
    return int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())


def clear_edge_columns(im: Image.Image) -> tuple[int, int]:
    """左右两侧完全透明（整列 alpha==0）的列数。"""
    a = np.array(im.convert("RGBA"))[..., 3]
    cols = a.any(axis=0)
    if not cols.any():
        return im.width, im.width
    return int(np.argmax(cols)), int(np.argmax(cols[::-1]))


def tree_root_cx(cell: Image.Image, y_lo: int = 800, y_hi: int = 850, thresh: int = 96, min_run: int = 60) -> int:
    """真实根脚中心：近地树干（y_lo..y_hi）每行最长实心横段（>min_run px）中点的中位数。"""
    a = np.array(cell.convert("RGBA"))[..., 3]
    centers: list[float] = []
    for y in range(y_lo, y_hi + 1, 5):
        row = a[y] > thresh
        best = (0, 0)
        start = None
        for x, v in enumerate(row):
            if v and start is None:
                start = x
            elif not v and start is not None:
                if x - 1 - start > best[1] - best[0]:
                    best = (start, x - 1)
                start = None
        if start is not None and len(row) - 1 - start > best[1] - best[0]:
            best = (start, len(row) - 1)
        if best[1] - best[0] >= min_run:
            centers.append((best[0] + best[1]) / 2.0)
    if not centers:
        raise ValueError("tree_root_cx: 找不到近地树干横段")
    return int(round(float(np.median(centers))))


def build_tree_slice(name: str, cell: Image.Image, spec: dict) -> tuple[Image.Image, dict]:
    """按根脚中心 + 完整 bbox 重切一株海棠并产出切片；任何触边/截断直接断言失败。"""
    root_cx = tree_root_cx(cell)
    sb = alpha_bbox(cell, 16)
    width = TREE_CROP_WIDTH
    x0 = int(round(root_cx - width / 2))
    x1 = x0 + width
    y0, y1 = spec["y0"], spec["y1"]
    margin_l, margin_r = sb[0] - x0, (x1 - 1) - sb[2]
    assert margin_l >= TREE_MIN_SIDE_MARGIN_SRC, f"{name}: 左缘切到树冠 x0={x0} bbox={sb} marginL={margin_l}"
    assert margin_r >= TREE_MIN_SIDE_MARGIN_SRC, f"{name}: 右缘切到树冠 x1={x1} bbox={sb} marginR={margin_r}"
    assert y0 <= sb[1] - 8, f"{name}: 顶缘切到树冠 y0={y0} bbox={sb}"
    assert y1 < sb[3], f"{name}: 基线 y1={y1} 应裁掉 y>={y1} 的泥地/落瓣（bbox 底 {sb[3]}）"
    im = crop_centered_x(cell, root_cx, y0, y1, width)
    clean = alpha_cleanup(im, 10)
    out = sharpen(fit_height(clean, TREE_OUTPUT_H))
    left_clear, right_clear = clear_edge_columns(out)
    assert left_clear >= TREE_MIN_EDGE_MARGIN_OUT, f"{name}: 输出切片左缘仅 {left_clear} 列透明"
    assert right_clear >= TREE_MIN_EDGE_MARGIN_OUT, f"{name}: 输出切片右缘仅 {right_clear} 列透明（树冠被切）"
    ob = alpha_bbox(out, 16)
    meta = {
        "rootCx": root_cx,
        "sourceBbox16": list(sb),
        "crop": [x0, y0, x1, y1],
        "sourceMargin": {"left": margin_l, "right": margin_r, "top": sb[1] - y0},
        "outputBbox16": list(ob),
        "edgeMargin": {"left": left_clear, "right": right_clear, "top": ob[1]},
        "belowBaselineAlpha16": int((np.array(cell)[..., 3][y1:] > 16).sum()),
    }
    return out, meta


def tree_expected_probes(im: Image.Image, col: int, row: int, flip: bool, tile: int = 48, cols: int = 48, rows: int = 72) -> list[dict]:
    """与 compose-cining-map.py 的 add_standee() 同一套探针口径（供 --check 重算对拍 gen）。"""
    alpha = im.getchannel("A")
    if flip:
        alpha = alpha.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    aw, ah = alpha.size
    x_src, y_src = col * tile + tile / 2, row * tile + tile * 0.72
    left, top = x_src - aw / 2, y_src - ah
    am = np.array(alpha)
    probes: list[dict] = []
    for rr in range(max(0, int(top // tile)), min(rows - 1, int((y_src - 1) // tile)) + 1):
        for cc in range(max(0, int(left // tile)), min(cols - 1, int((left + aw - 1) // tile)) + 1):
            lx0 = max(0, int(round(cc * tile - left)))
            lx1 = min(aw, int(round((cc + 1) * tile - left)))
            ly0 = max(0, int(round(rr * tile - top)))
            ly1 = min(ah, int(round((rr + 1) * tile - top)))
            if lx1 <= lx0 or ly1 <= ly0:
                continue
            wgt = float((am[ly0:ly1, lx0:lx1] > 24).sum()) / float(tile * tile)
            if wgt >= 0.05:
                probes.append({"col": cc, "row": rr, "weight": round(min(1.5, wgt), 3)})
    probes.sort(key=lambda p: p["weight"], reverse=True)
    return probes[:36]


def probe_coverage(im: Image.Image, flip: bool, probes: list[dict], col: int, row: int, tile: int = 48) -> dict:
    """探针格覆盖的 alpha>24 像素占全冠 / 右 1/4 树冠的比例（校验新增右侧树冠仍被覆盖）。"""
    alpha = im.getchannel("A")
    if flip:
        alpha = alpha.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    aw, ah = alpha.size
    am = np.array(alpha)
    x_src, y_src = col * tile + tile / 2, row * tile + tile * 0.72
    left, top = x_src - aw / 2, y_src - ah
    solid = am > 24
    covered = np.zeros_like(solid)
    for p in probes:
        cc, rr = p["col"], p["row"]
        lx0 = max(0, int(round(cc * tile - left)))
        lx1 = min(aw, int(round((cc + 1) * tile - left)))
        ly0 = max(0, int(round(rr * tile - top)))
        ly1 = min(ah, int(round((rr + 1) * tile - top)))
        if lx1 > lx0 and ly1 > ly0:
            covered[ly0:ly1, lx0:lx1] = True
    total = int(solid.sum())
    hit = int((solid & covered).sum())
    rq = solid.copy()
    rq[:, : int(aw * 0.75)] = False
    rq_total = int(rq.sum())
    rq_hit = int((rq & covered).sum())
    return {
        "solidPixels": total, "coveredByProbes": hit,
        "all": round(hit / total, 4) if total else 0.0,
        "rightQuarterPixels": rq_total, "rightQuarterCovered": rq_hit,
        "rightQuarter": round(rq_hit / rq_total, 4) if rq_total else 0.0,
    }


def resolve_tree_source() -> Path | None:
    for cand in (SRC.get("B"), ROOT / ".evidence" / "cining-polish" / "garden" / "assets-src" / "sheet-B-standees.png"):
        if cand is not None and Path(cand).exists():
            return Path(cand)
    return None


def check_trees(source: Path | None, *, selftest: bool = False) -> dict:
    """只读体检：入库切片 + 运行时 webp 的透明余量/尺寸/探针；源图可用时逐像素核对树冠完整性。"""
    failures: list[str] = []
    report: dict = {
        "ok": True, "sourceChecked": False,
        "source": str(source) if source else None,
        "constants": {
            "TREE_OUTPUT_H": TREE_OUTPUT_H, "TREE_CROP_WIDTH": TREE_CROP_WIDTH,
            "TREE_MIN_SIDE_MARGIN_SRC": TREE_MIN_SIDE_MARGIN_SRC, "TREE_MIN_EDGE_MARGIN_OUT": TREE_MIN_EDGE_MARGIN_OUT,
        },
        "trees": {}, "selftest": None, "failures": failures,
    }
    B = None
    if source is not None and source.exists():
        B = Image.open(source).convert("RGBA")
        report["sourceChecked"] = True
    selftest_rows: dict = {}

    for name, spec in TREE_SPECS.items():
        slice_path, webp_path = SLICES / f"{name}.png", OUT / f"{name}.webp"
        if not slice_path.exists() or not webp_path.exists():
            failures.append(f"{name}: 缺少切片 {slice_path} 或运行时 webp {webp_path}")
            continue
        sim = Image.open(slice_path).convert("RGBA")
        wim = Image.open(webp_path).convert("RGBA")
        b16 = alpha_bbox(sim, 16)
        left_clear, right_clear = clear_edge_columns(sim)
        w_left, w_right = clear_edge_columns(wim)
        wb16 = alpha_bbox(wim, 16)
        probes = tree_expected_probes(sim, spec["col"], spec["row"], spec["flip"])
        info: dict = {
            "slice": str(slice_path.relative_to(ROOT)),
            "runtime": str(webp_path.relative_to(ROOT)),
            "sliceSize": [sim.width, sim.height],
            "runtimeSize": [wim.width, wim.height],
            "outputBbox16": list(b16),
            "edgeMargin": {"left": left_clear, "right": right_clear, "top": b16[1], "rightAlpha16": sim.width - 1 - b16[2]},
            "runtimeEdgeMargin": {"left": w_left, "right": w_right, "rightAlpha16": wim.width - 1 - wb16[2]},
            "probes": probes,
            "probeCoverage": probe_coverage(sim, spec["flip"], probes, spec["col"], spec["row"]),
        }
        if tuple(sim.size) != tuple(wim.size):
            failures.append(f"{name}: 运行时 webp 尺寸 {wim.size} 与切片 {sim.size} 不一致")
        if sim.height != TREE_OUTPUT_H:
            failures.append(f"{name}: 切片高应 {TREE_OUTPUT_H}，实际 {sim.height}")
        if right_clear < TREE_MIN_EDGE_MARGIN_OUT:
            failures.append(f"{name}: 切片右缘仅 {right_clear} 列完全透明（<{TREE_MIN_EDGE_MARGIN_OUT}），树冠被切")
        if left_clear < TREE_MIN_EDGE_MARGIN_OUT:
            failures.append(f"{name}: 切片左缘仅 {left_clear} 列完全透明（<{TREE_MIN_EDGE_MARGIN_OUT}）")
        if w_right < TREE_MIN_EDGE_MARGIN_OUT - 1 or w_left < TREE_MIN_EDGE_MARGIN_OUT - 1:
            failures.append(f"{name}: 运行时 webp 透明余量不足 L={w_left} R={w_right}")
        # 主体不得触顶，且底部仍切在基线上（原样裁掉泥地/落瓣）
        if b16[1] < 2:
            failures.append(f"{name}: 切片顶部触边 top={b16[1]}")
        if b16[3] != sim.height - 1:
            failures.append(f"{name}: 切片底部应保持基线切点（bbox 底 {b16[3]} vs 高 {sim.height}）")

        if B is not None:
            cell = B.crop(spec["box"])
            root_cx = tree_root_cx(cell)
            sb = alpha_bbox(cell, 16)
            width = TREE_CROP_WIDTH
            x0 = int(round(root_cx - width / 2))
            x1 = x0 + width
            y0, y1 = spec["y0"], spec["y1"]
            margin_l, margin_r = sb[0] - x0, (x1 - 1) - sb[2]
            old_right = spec["old_right"]
            # 旧窗口右界之外确实还有完整花枝（源图 alpha>16），即旧切片裁掉的正是这些内容
            cell_alpha = np.array(cell)[..., 3]
            recovered_mask = np.zeros_like(cell_alpha, dtype=bool)
            recovered_mask[y0:y1, old_right + 1:sb[2] + 1] = cell_alpha[y0:y1, old_right + 1:sb[2] + 1] > 16
            recovered = int(recovered_mask.sum())
            # 逐像素核对：与 main() 同一流程重算 alpha（alpha_cleanup → fit_height；sharpen 不改 alpha），
            # 必须与入库切片 alpha 完全相等 → 源图树冠内容（含右侧花枝）一像素不漏。
            expected_alpha = np.array(fit_height(alpha_cleanup(crop_centered_x(cell, root_cx, y0, y1, width), 10), TREE_OUTPUT_H).getchannel("A"))
            actual_alpha = np.array(sim.getchannel("A"))
            same_alpha = bool(expected_alpha.shape == actual_alpha.shape and np.array_equal(expected_alpha, actual_alpha))
            info["source"] = {
                "bbox16": list(sb),
                "rootCx": root_cx,
                "crop": [x0, y0, x1, y1],
                "marginL": margin_l, "marginR": margin_r, "marginTop": sb[1] - y0,
                "belowBaselineAlpha16": int((cell_alpha[y1:] > 16).sum()),
                "oldRight": old_right,
                "oldRightColAlpha16": int((cell_alpha[y0:y1, old_right] > 16).sum()),
                "recoveredAlpha16": recovered,
                "expectedOutputSize": list(fit_height(alpha_cleanup(crop_centered_x(cell, root_cx, y0, y1, width), 10), TREE_OUTPUT_H).size),
            }
            info["sourceAlphaMatch"] = same_alpha
            if margin_l < TREE_MIN_SIDE_MARGIN_SRC or margin_r < TREE_MIN_SIDE_MARGIN_SRC:
                failures.append(f"{name}: 源 bbox 距裁切窗口左右余量不足 L={margin_l} R={margin_r}")
            if not same_alpha:
                failures.append(f"{name}: 入库切片 alpha 与源图按新窗口重切结果不一致（内容缺失/被改）")
            if recovered <= 0:
                failures.append(f"{name}: 源图旧右界之外没有树冠像素？旧窗口={old_right} bbox={sb}")
            if selftest:
                # 反向证明：用旧参数（宽 940 / cx 466、424）切出来的切片必须被右缘护栏判红
                old_cx = 466 if name == "tree-bloom" else 424
                old_out = sharpen(fit_height(alpha_cleanup(crop_centered_x(cell, old_cx, y0, y1, 940), 10), TREE_OUTPUT_H))
                old_l, old_r = clear_edge_columns(old_out)
                old_sb = alpha_bbox(old_out, 16)
                flagged = old_r < TREE_MIN_EDGE_MARGIN_OUT
                selftest_rows[name] = {
                    "oldCx": old_cx, "oldWidth": 940, "oldRight": old_cx + 470,
                    "oldSize": list(old_out.size), "oldEdgeMargin": {"left": old_l, "right": old_r},
                    "oldRightAlpha16Px": int((np.array(old_out)[..., 3][:, old_out.width - 1] > 16).sum()),
                    "oldBbox16": list(old_sb), "flaggedByGuard": flagged,
                }
                if not flagged:
                    failures.append(f"{name}: selftest 旧窗口未被右缘护栏识别")
        report["trees"][name] = info

    if selftest:
        report["selftest"] = selftest_rows
        if not report["sourceChecked"]:
            failures.append("selftest 需要源图 sheet-B-standees.png（本地 job 目录或 .evidence 副本）")
    report["ok"] = len(failures) == 0
    return report


def clean_edge_components(im: Image.Image) -> tuple[Image.Image, int]:
    """去除离主体很远的低 alpha 杂点（B 右下格右缘的残线/右下角残渣）。"""
    a = np.array(im.convert("RGBA"))
    alpha = a[..., 3]
    mask = alpha > 32
    h, w = mask.shape
    seen = np.zeros_like(mask)
    comps = []
    for y in range(h):
        for x in range(w):
            if not mask[y, x] or seen[y, x]:
                continue
            q = deque([(x, y)])
            seen[y, x] = True
            pts = []
            while q:
                px, py = q.popleft()
                pts.append((px, py))
                for nx, ny in ((px + 1, py), (px - 1, py), (px, py + 1), (px, py - 1)):
                    if 0 <= nx < w and 0 <= ny < h and mask[ny, nx] and not seen[ny, nx]:
                        seen[ny, nx] = True
                        q.append((nx, ny))
            comps.append(pts)
    comps.sort(key=len, reverse=True)
    kept = np.zeros_like(mask)
    if comps:
        main = comps[0]
        ys = [p[1] for p in main]
        xs = [p[0] for p in main]
        # 保留主体 + 紧邻主体的碎片（<=12px 间隙），剔除贴边孤立噪点
        for pts in comps:
            cx = sum(p[0] for p in pts) / len(pts)
            cy = sum(p[1] for p in pts) / len(pts)
            if len(pts) >= 40 or (min(xs) - 12 <= cx <= max(xs) + 12 and min(ys) - 12 <= cy <= max(ys) + 12):
                for px, py in pts:
                    kept[py, px] = True
    kernel = 3
    grew = kept.copy()
    for dy in range(-kernel, kernel + 1):
        for dx in range(-kernel, kernel + 1):
            if dx * dx + dy * dy > kernel * kernel:
                continue
            ys0, ys1 = max(0, -dy), min(h, h - dy)
            xs0, xs1 = max(0, -dx), min(w, w - dx)
            grew[ys0:ys1, xs0:xs1] |= kept[ys0 + dy:ys1 + dy, xs0 + dx:xs1 + dx]
    removed = int(((alpha > 0) & (~grew)).sum())
    alpha2 = np.where(grew, alpha, 0).astype(np.uint8)
    a[..., 3] = alpha2
    a[alpha2 == 0] = 0
    return Image.fromarray(a, "RGBA"), removed


def save_slice(name: str, im: Image.Image, report: dict, *, runtime: bool = True) -> None:
    SLICES.mkdir(parents=True, exist_ok=True)
    im.save(SLICES / f"{name}.png")
    arr = np.array(im)
    info = {
        "sourcePx": [im.width, im.height],
        "worldPxAt2x": [im.width * 2, im.height * 2],
        "alphaOpaque": int((arr[..., 3] == 255).sum()),
        "alphaSemi": int(((arr[..., 3] > 0) & (arr[..., 3] < 255)).sum()),
        "alphaZero": int((arr[..., 3] == 0).sum()),
        "runtime": runtime,
    }
    if runtime:
        OUT.mkdir(parents=True, exist_ok=True)
        im.save(OUT / f"{name}.webp", "WEBP", quality=92, method=6)
        info["webpBytes"] = (OUT / f"{name}.webp").stat().st_size
    report[name] = info


def main() -> None:
    args = sys.argv[1:]
    if "--check" in args or "--selftest" in args:
        result = check_trees(resolve_tree_source(), selftest="--selftest" in args)
        print(json.dumps(result, ensure_ascii=False))
        sys.exit(0 if result["ok"] else 1)
    report: dict = {"sources": {k: str(v) for k, v in SRC.items()}, "sprites": {}, "materials": {}, "trees": {}}
    B = Image.open(SRC["B"]).convert("RGBA")
    A = Image.open(SRC["A"]).convert("RGBA")
    C = Image.open(SRC["C"]).convert("RGBA")

    # ---------- B 主景（2×2，单位 1024） ----------
    # 盛花/枯枝（2026-12-20 邮件 272）：按真实根脚中心 + 完整 bbox 宽窗重切，不再裁右侧树冠；
    # 纵向沿用原基线，只裁掉树根基线以下的泥地/落瓣/地面阴影（地面投影由合成脚本统一画）。
    for name, spec in TREE_SPECS.items():
        out, tree_meta = build_tree_slice(name, B.crop(spec["box"]), spec)
        save_slice(name, out, report["sprites"])
        report["sprites"][name]["tree"] = tree_meta
        report["trees"][name] = tree_meta
    # 牡丹主景：2026-12-20 邮件 258 反馈花头比主角头还大。
    # 主角头宽 125 源px × 0.6138 ≈ 76.7 设计px；本图最大花头 39 源px，
    # 按 0.55 整体缩到 66 高（显示 132 设计px、花头 43）后不超过头宽。
    peony = B.crop((40, 1124, 984, 1932))
    out = sharpen(fit_height(alpha_cleanup(peony, 10), 66))
    save_slice("peony-main", out, report["sprites"])
    # 叠石主景：右下格，显式清除右缘残线与右下角杂点（alpha>32 主体 bbox 102..929 / 119..913）
    br = B.crop((1024 + 88, 1024 + 104, 1024 + 944, 1024 + 928))
    cleaned, removed = clean_edge_components(alpha_cleanup(br, 10))
    report["rockeryRemovedPixels"] = removed
    out = sharpen(fit_height(cleaned, 216))
    save_slice("rockery", out, report["sprites"])
    # 额外保存去杂点后的右下格证据
    ev = ROOT / ".evidence" / "cining-polish" / "garden" / "b-src"
    ev.mkdir(parents=True, exist_ok=True)
    cleaned.save(ev / "b-BR-clean.png")

    # ---------- C 小品水岸（4×4 透明） ----------
    # 牡丹两色同样按 0.55 整体缩：pink 96→53（最大花头 56→31 源px），white 98→54（48→26）。
    target_h = {
        "lantern": 140, "peony-pink": 53, "peony-white": 54,
    }
    target_w = {
        "reeds": 120, "hosta": 124, "hedge-h": 148,
        "lotus": 140, "petals": 104,
    }
    for name, box in C_ITEM_BOXES:
        crop = C.crop(box)
        clean = alpha_cleanup(crop, 10)
        if name in target_h:
            out = fit_height(clean, target_h[name])
        else:
            out = fit_width(clean, target_w[name])
        out = sharpen(out, 40)
        save_slice(name, out, report["sprites"], runtime=name in RUNTIME_SPRITES)

    # ---------- A 材质图鉴：只取底排 5 块真实材质（其余 11 格是人物分镜，不使用） ----------
    MAT_REFS.mkdir(parents=True, exist_ok=True)
    for name, box in A_MATS:
        crop = A.crop(box).convert("RGB")
        crop.save(MAT_REFS / f"{name}.png")
        # A 图鉴只作人工取色/质感参考存档；cining_art.py / compose-cining-map.py 不读取这些 PNG。
        report["materials"][name] = {"sourcePx": [crop.width, crop.height], "box": list(box), "readByGenerator": False}
    report["A_note"] = "A 图鉴仅底排 5 块材质（金瓦/深瓦/朱墙/白石/青石板）可用；其余 11 格为人物分镜，按指示不重试，仅作参考与局部材质源。"
    report["materials_note"] = "mat-*.png 只作为人工取色/质感参考存档在 evidence；生成器没有读取这些文件，色板来自 cining_art.py 的 P 手工调色。"
    report["B_note"] = "B 主景：右下格右缘淡线与右下角残点经 alpha 清理与主连通域剔除；树根基线以下地面杂项裁掉，由合成脚本统一投影。海棠两株（2026-12-20 邮件 272）按根脚中心 460/452 + 完整 bbox 宽窗 1080 重切，输出 384×304 / 388×304，左右各留 ≥8 列完全透明。"

    REPORT.parent.mkdir(parents=True, exist_ok=True)
    REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=2))
    print(f"[slice] sprites={len(report['sprites'])} materials={len(report['materials'])}")
    for k, v in report["sprites"].items():
        tail = f"runtime webp {v['webpBytes']//1024}KB" if v["runtime"] else "baked-only (no runtime webp)"
        print(f"  {k:14s} {v['sourcePx'][0]:4d}x{v['sourcePx'][1]:4d} -> world {v['worldPxAt2x'][0]}x{v['worldPxAt2x'][1]}  {tail}")
    print("  rockeryRemovedPixels", report.get("rockeryRemovedPixels"))


if __name__ == "__main__":
    main()
