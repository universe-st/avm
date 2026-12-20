#!/usr/bin/env python3
"""慈宁宫 C4 机关美化素材：从 Seedream 5.5 原生 Alpha 源图裁切/缩放/落成运行时 WebP。

输入（只读）：`~/.dsh/game-material-master/image-jobs/<jobId>/out/img-00.png`
  bridge  imxvj6d2if3fc0c  AVM 慈宁宫汉白玉石桥（俯视）
  bell    imxvj6d2o70233c  AVM 慈宁宫铜铃桥座（须弥座钟架）
  stone   imxvj6d2u7c5978  AVM 慈宁宫石花桥座（须弥座石莲）

输出：
  public/assets/img/map/ch01/cining/puzzle/bridge.webp      1344×576（两桥共用；7×3 格设计 672×288 的 2×）
  public/assets/img/map/ch01/cining/puzzle/bell-seat.webp   400×512
  public/assets/img/map/ch01/cining/puzzle/stone-seat.webp  504×448

2026-12-20 修「桥边缘和池塘边上有缝隙」：原桥图放在 1344×576 里时上下有 18px 透明留边、左右端有斜切圆角，
桥格四周露水；先改为 1432×576 铺满并每端搭接 0.23 格；用户再指出「可以用一下变形拉伸工具，把桥的左右两边
拉竖直，让桥边和池塘边完美贴合起来」→ 现在裁边图直接铺满 1344×576（7×3 格 672×288 的 2×），并对桥做
**端头拉直变形**：对每一行（主体/栏杆所在、横向覆盖 ≥72% 画宽的行），把该行的不透明范围 [l,r] 线性
重采样到整行 [0,W-1]——两端的波浪边/圆角被拉成垂直直边、正好落在桥格边线，运行期按 672×288 整格铺，
不再需要搭接。
  .evidence/cining-bridge-bell/manifest.json

确定性：alpha 裁边、等比缩放/铺满、**色调匹配（调色）**、q92 WebP 编码；不重绘内容。
调色（2026-12-20 用户反馈「你调一下色调，感觉在场景里有点突兀」）：生成图比宫苑场景更亮更暖
（桥面受光区实测 lum≈0.80 / sat≈0.24，周边青灰宫砖 lum≈0.47 / sat≈0.12、岸沿石 0.63 / 0.19）。
GRADE 表对三张图做确定性调色：亮度不变式去饱和 → 轻微冷白平衡 → gamma/增益压高光；
桥的力度最大（降饱和到 ~55%、压暗高光约 12%、略偏冷白），桥座只轻调，保留铜钟朱漆/铜绿与石莲的材质辨识度。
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
    "bridge": {"job": "imxvj6d2if3fc0c", "file": "bridge.webp", "canvas": (1344, 576), "stretch": True, "warp_ends": True, "label": "汉白玉石桥（俯视，7×3 格铺满 + 端头拉直；两侧云纹石栏 + 望柱）"},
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


# 调色参数（2026-12-20 色调融入场景）：desat=保留的色度比例；cool=RGB 冷白平衡乘子；
# gamma/gain=压高光的色调曲线（sRGB 空间，out = (in^gamma) * gain）；lift=暗部轻微抬升。
GRADE = {
    "bridge": {"desat": 0.58, "cool": (0.985, 1.0, 1.03), "gamma": 1.2, "gain": 0.86, "lift": 0.0},
    "bell": {"desat": 0.8, "cool": (0.99, 1.0, 1.025), "gamma": 1.05, "gain": 0.96, "lift": 0.0},
    "stone": {"desat": 0.82, "cool": (0.99, 1.0, 1.025), "gamma": 1.03, "gain": 0.97, "lift": 0.0},
}


def straighten_ends(im: Image.Image, *, min_span: float = 0.72) -> tuple[Image.Image, int]:
    """端头拉直变形（2026-12-20 用户要求「把桥的左右两边拉竖直，让桥边和池塘边完美贴合起来」）。

    对每一行：取 alpha>16 的横向范围 [l, r]；若该行横向覆盖 ≥ min_span×画宽（桥面/栏杆所在的主体行，
    跳过顶部望柱尖与底部零碎装饰行），把这一行的内容沿 x 线性重采样铺满 [0, W-1]，两端 alpha 置 255。
    这样每行的桥体都抵到画布左右边界 → 桥的左右两端变成垂直直边，正好落在桥格的池岸边线上（无需搭接）。
    返回 (拉直后的图, 被拉直的行数)。
    """
    arr = np.asarray(im.convert("RGBA")).astype(np.float32)
    H, W = arr.shape[:2]
    alpha = arr[:, :, 3]
    out = arr.copy()
    rows = 0
    for y in range(H):
        xs = np.where(alpha[y] > ALPHA_TRIM)[0]
        if xs.size == 0:
            continue
        l, r = int(xs.min()), int(xs.max())
        if (r - l + 1) < min_span * W:
            continue
        src_x = np.linspace(l, r, W).astype(np.float32)
        x0 = np.floor(src_x).astype(int)
        x1 = np.minimum(x0 + 1, W - 1)
        f = (src_x - x0)[:, None]
        row = arr[y, x0] * (1.0 - f) + arr[y, x1] * f
        row[0, 3] = 255.0
        row[-1, 3] = 255.0
        out[y] = row
        rows += 1
    return Image.fromarray(np.clip(out, 0.0, 255.0).astype(np.uint8), "RGBA"), rows


def grade_image(im: Image.Image, params: dict) -> Image.Image:
    """对 RGBA 图做确定性调色（只动 RGB，alpha 不动）。"""
    arr = np.asarray(im.convert("RGBA")).astype(np.float32) / 255.0
    rgb = arr[..., :3]
    lum = rgb @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
    desat = float(params.get("desat", 1.0))
    rgb = lum[..., None] + (rgb - lum[..., None]) * desat
    rgb = np.clip(rgb * np.array(params.get("cool", (1.0, 1.0, 1.0)), dtype=np.float32), 0.0, 1.0)
    gamma = float(params.get("gamma", 1.0))
    gain = float(params.get("gain", 1.0))
    lift = float(params.get("lift", 0.0))
    rgb = np.power(rgb, gamma) * gain + lift * (1.0 - rgb)
    out = np.concatenate([np.clip(rgb, 0.0, 1.0), arr[..., 3:4]], axis=-1)
    return Image.fromarray((out * 255.0 + 0.5).astype(np.uint8), "RGBA")


def build_one(name: str, spec: dict, src_root: Path) -> dict:
    extra: dict = {}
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
        # 桥：裁边后的艺术区直接铺满目标画布（7×3 格 1344×576 = 设计 672×288 的 2×）。
        out = crop.resize((W, H), Image.LANCZOS)
        if spec.get("warp_ends"):
            out, warped_rows = straighten_ends(out)
            extra["warpedRows"] = warped_rows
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
    out = grade_image(out, GRADE.get(name, {}))
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    dst = OUT_DIR / spec["file"]
    out.save(dst, "WEBP", quality=92, method=6, lossless=False)
    a = np.array(out)[:, :, 3]
    ys, xs = np.where(a > 0)
    return {
        "name": name,
        "jobId": spec["job"],
        "label": spec["label"],
        "grade": GRADE.get(name, {}),
        **extra,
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
        if name == "bridge":
            # 桥：端头拉直后左右两列在主体行必须不透明（垂直直边抵到桥格线），不再要求四角透明。
            left_opaque = int((a[:, 0] > 128).sum()); right_opaque = int((a[:, -1] > 128).sum())
            edges_ok = left_opaque >= 300 and right_opaque >= 300
            good = dims_ok and edges_ok and hash_ok and opaque > 0.12 and im.format == "WEBP"
            print(f"[check] {name}: size={im.size} format={im.format} left_opaque={left_opaque} right_opaque={right_opaque} opaque={opaque:.3f} hash={hash_ok} -> {'OK' if good else 'FAIL'}")
        else:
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
