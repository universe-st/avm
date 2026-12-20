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

# 运行时真正用到的 12 类立物（与 CINING_MAP_STANDEES 的唯一类型一致）。
# 半截檐 eave（2026-12-19）与残碑 stele（2026-12-20 邮件 258）已按实机反馈移除；
# stele 的源切片 assets-src/cining-polish/slices/stele.png 仅作历史存档，不再切、不再发布。
# lotus / petals 只烘进底图，不发布 runtime 贴片；其余 4 件（potted/hedge-corner/bank/rock-small）不切也不发布。
RUNTIME_SPRITES = {
    "tree-bloom", "tree-bare", "peony-main", "rockery", "lantern",
    "reeds", "hosta", "hedge-h", "rail", "post", "peony-pink", "peony-white",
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
    ("rail", (51, 1137, 463, 1427)),
    ("post", (674, 1073, 853, 1491)),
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
    report: dict = {"sources": {k: str(v) for k, v in SRC.items()}, "sprites": {}, "materials": {}}
    B = Image.open(SRC["B"]).convert("RGBA")
    A = Image.open(SRC["A"]).convert("RGBA")
    C = Image.open(SRC["C"]).convert("RGBA")

    # ---------- B 主景（2×2，单位 1024） ----------
    # 盛花/枯枝：水平以根脚居中；裁掉树根基线以下的泥地/落瓣/地面阴影（地面投影由合成脚本统一画）
    tl = B.crop((0, 0, 1024, 1024))
    tr = B.crop((1024, 0, 2048, 1024))
    bloom = crop_centered_x(tl, 466, 82, 938, 940)
    bare = crop_centered_x(tr, 424, 92, 938, 940)
    for name, im in (("tree-bloom", bloom), ("tree-bare", bare)):
        clean = alpha_cleanup(im, 10)
        out = sharpen(fit_height(clean, 304))
        save_slice(name, out, report["sprites"])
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
        "lantern": 140, "post": 140, "peony-pink": 53, "peony-white": 54,
    }
    target_w = {
        "reeds": 120, "hosta": 124, "hedge-h": 148, "rail": 192,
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
    report["B_note"] = "B 主景：右下格右缘淡线与右下角残点经 alpha 清理与主连通域剔除；树根基线以下地面杂项裁掉，由合成脚本统一投影。"

    REPORT.parent.mkdir(parents=True, exist_ok=True)
    REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=2))
    print(f"[slice] sprites={len(report['sprites'])} materials={len(report['materials'])}")
    for k, v in report["sprites"].items():
        tail = f"runtime webp {v['webpBytes']//1024}KB" if v["runtime"] else "baked-only (no runtime webp)"
        print(f"  {k:14s} {v['sourcePx'][0]:4d}x{v['sourcePx'][1]:4d} -> world {v['worldPxAt2x'][0]}x{v['worldPxAt2x'][1]}  {tail}")
    print("  rockeryRemovedPixels", report.get("rockeryRemovedPixels"))


if __name__ == "__main__":
    main()
