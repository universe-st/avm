#!/usr/bin/env python3
"""慈宁宫 C4 机关美化素材：从 Seedream 5.5 原生 Alpha 源图裁切/缩放/落成运行时 WebP。

输入（只读）：`~/.dsh/game-material-master/image-jobs/<jobId>/out/img-00.png`
  bridge  imxvj6d2if3fc0c  AVM 慈宁宫汉白玉石桥（俯视）
  bell    imxvj6d2o70233c  AVM 慈宁宫铜铃桥座（须弥座钟架）
  stone   imxvj6d2u7c5978  AVM 慈宁宫石花桥座（须弥座石莲）

输出：
  public/assets/img/map/ch01/cining/puzzle/bridge.webp      1432×576（两桥共用；艺术区铺满 3 格高、横向每端另含 0.23 格搭接）
  public/assets/img/map/ch01/cining/puzzle/bell-seat.webp   400×512
  public/assets/img/map/ch01/cining/puzzle/stone-seat.webp  504×448

2026-12-20 修「桥边缘和池塘边上有缝隙」：原桥图放在 1344×576（设计 672×288 的 2×）里，
上下透明留边 36/37px + 左右端约 18px 的斜切圆角 → 北/南各露 18 设计 px 的水、两端各露约 18px 水缝。
现在把裁边后的桥图直接铺满 1432×576（= 设计 716×288 的 2×：7×3 格 672px + 每端 22px 搭接），
运行期桥图按 716×288 显示、居中放回桥心：实体桥面抵到桥格边线，斜切端搭在岸/中轴石沿上。
  .evidence/cining-bridge-bell/manifest.json

确定性：只做 alpha 裁边、等比缩放、居中贴到透明画布、q92 WebP 编码；不重绘内容。
用法：python3 tools/build-cining-puzzle-assets.py [--check] [--src-root <dir>]
"""
from __future__ import annotations

import argparse
import hashlib
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_SRC_ROOT = Path.home() / ".dsh" / "game-material-master" / "image-jobs"
OUT_DIR = ROOT / "public" / "assets" / "img" / "map" / "ch01" / "cining" / "puzzle"
MANIFEST = ROOT / ".evidence" / "cining-bridge-bell" / "manifest.json"

# name: (jobId, 输出文件名, 目标画布 W, H, 模式)
#   fill  = 等比缩放到目标宽度后居中贴进画布（bridge：保留长宽比，上下透明留边）
#   height= 等比缩放到目标高度（bell / stone：画布即裁边后的等比尺寸）
SPECS = {
    "bridge": {"job": "imxvj6d2if3fc0c", "file": "bridge.webp", "canvas": (1432, 576), "stretch": True, "label": "汉白玉石桥（俯视，铺满 7×3 格并每端搭接 0.23 格；两侧云纹石栏 + 望柱）"},
    "bell": {"job": "imxvj6d2o70233c", "file": "bell-seat.webp", "canvas": (400, 512), "height": 512, "label": "铜铃桥座（须弥座 + 朱漆钟架 + 青铜古钟）"},
    "stone": {"job": "imxvj6d2u7c5978", "file": "stone-seat.webp", "canvas": (504, 448), "height": 448, "label": "石莲桥座（须弥座 + 石雕莲花按压机关）"},
}
ALPHA_TRIM = 16


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def alpha_bbox(alpha: np.ndarray) -> tuple[int, int, int, int]:
    ys, xs = np.where(alpha > 0)
    if len(xs) == 0:
        raise SystemExit("源图整张 alpha 为空")
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1


def build_one(name: str, spec: dict, src_root: Path) -> dict:
    src = src_root / spec["job"] / "out" / "img-00.png"
    if not src.exists():
        raise SystemExit(f"缺少源图：{src}")
    im = Image.open(src).convert("RGBA")
    arr = np.array(im)
    # Seedream 原生 Alpha 图在右/下边缘有 alpha≈8–14 的 1px 编码残噪（非主体）；先清掉再裁边。
    arr[:, :, 3] = np.where(arr[:, :, 3] <= ALPHA_TRIM, 0, arr[:, :, 3])
    im = Image.fromarray(arr, "RGBA")
    x0, y0, x1, y1 = alpha_bbox(arr[:, :, 3])
    crop = im.crop((x0, y0, x1, y1))
    cw, ch = crop.size
    W, H = spec["canvas"]
    if spec.get("stretch"):
        # 桥：裁边后的艺术区直接铺满目标画布（横向 0.93 收窄，换掉上下 18px 透明留边并带端头搭接）。
        out = crop.resize((W, H), Image.LANCZOS)
    elif "width" in spec:
        w = spec["width"]
        h = round(ch * w / cw)
        if h > H:
            raise SystemExit(f"{name}: 等比缩放后高 {h} 超出画布 {H}")
        resized = crop.resize((w, h), Image.LANCZOS)
        out = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        out.alpha_composite(resized, ((W - w) // 2, (H - h) // 2))
    else:
        h = spec["height"]
        w = round(cw * h / ch)
        if w > W:
            raise SystemExit(f"{name}: 等比缩放后宽 {w} 超出画布 {W}")
        resized = crop.resize((w, h), Image.LANCZOS)
        out = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        out.alpha_composite(resized, ((W - w) // 2, (H - h) // 2))
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    dst = OUT_DIR / spec["file"]
    out.save(dst, "WEBP", quality=92, method=6, lossless=False)
    a = np.array(out)[:, :, 3]
    ys, xs = np.where(a > 0)
    return {
        "name": name,
        "jobId": spec["job"],
        "label": spec["label"],
        "source": str(src),
        "sourceSha256": sha256(src),
        "sourceSize": [im.width, im.height],
        "alphaTrimBox": [x0, y0, x1, y1],
        "trimmedSize": [cw, ch],
        "output": f"public/assets/img/map/ch01/cining/puzzle/{spec['file']}",
        "outputSha256": sha256(dst),
        "outputSize": [W, H],
        "bytes": dst.stat().st_size,
        "artBox": [int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1],
        "alphaCoverage": round(float((a > 250).mean()), 4),
        "transparentCorners": bool(a[0, 0] == 0 and a[0, -1] == 0 and a[-1, 0] == 0 and a[-1, -1] == 0),
    }


def check(manifest: dict) -> bool:
    ok = True
    for name, spec in SPECS.items():
        dst = OUT_DIR / spec["file"]
        if not dst.exists():
            print(f"[check] missing {dst}")
            ok = False
            continue
        im = Image.open(dst)
        arr = np.array(im.convert("RGBA"))
        a = arr[:, :, 3]
        corners_clear = bool(a[0, 0] == 0 and a[0, -1] == 0 and a[-1, 0] == 0 and a[-1, -1] == 0)
        rec = manifest["assets"].get(name, {})
        dims_ok = im.size == tuple(spec["canvas"])
        hash_ok = rec.get("outputSha256") == sha256(dst)
        opaque = float((a > 250).mean())
        good = dims_ok and corners_clear and hash_ok and opaque > 0.12 and im.format == "WEBP"
        print(f"[check] {name}: size={im.size} format={im.format} corners_clear={corners_clear} opaque={opaque:.3f} hash={hash_ok} -> {'OK' if good else 'FAIL'}")
        ok = ok and good
    return ok


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true")
    ap.add_argument("--src-root", default=str(DEFAULT_SRC_ROOT))
    args = ap.parse_args()
    if args.check:
        if not MANIFEST.exists():
            print(f"[check] missing manifest: {MANIFEST}")
            return 1
        return 0 if check(json.loads(MANIFEST.read_text())) else 1
    src_root = Path(args.src_root)
    assets = {}
    for name, spec in SPECS.items():
        rec = build_one(name, spec, src_root)
        assets[name] = rec
        print(f"[build] {name}: {rec['trimmedSize']} → {rec['outputSize']} ({rec['bytes']} B) artBox={rec['artBox']}")
    manifest = {
        "note": "慈宁宫 C4 两座半桥 + 铜铃/石莲桥座（2026-12-20）。源图见 docs/ASSET-CREDITS.md §40；不重绘、不改内容。",
        "generator": "tools/build-cining-puzzle-assets.py",
        "assets": assets,
    }
    MANIFEST.parent.mkdir(parents=True, exist_ok=True)
    MANIFEST.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")
    print(f"[build] manifest → {MANIFEST.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
