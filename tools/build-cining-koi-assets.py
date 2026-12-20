#!/usr/bin/env python3
"""慈宁宫断桥池锦鲤素材：Seedream 5.5 原生 Alpha 2×2 四宫格 → 4 张独立透明贴图。

输入（只读）：`~/.dsh/game-material-master/image-jobs/imxvkhayp55e7b6/out/img-00.png`
  「AVM 慈宁宫断桥池锦鲤（俯视四色）」2×2 四宫格：红白 / 橙金 / 三色 / 墨锦鲤，头朝上。

输出（静图切片，作序列首帧的源素材；运行期用的是 `tools/build-cining-koi-anim.py` 生成的游动 strip）：
  assets-src/cining-polish/koi/koi-0.png  红白锦鲤
  assets-src/cining-polish/koi/koi-1.png  橙金锦鲤
  assets-src/cining-polish/koi/koi-2.png  三色锦鲤
  assets-src/cining-polish/koi/koi-3.png  墨锦鲤
  （每张裁掉透明边、等比缩到高 200px、含轻微确定性调色，PNG RGBA）
  .evidence/cining-koi/manifest.json

确定性：清 Seedream 原生 Alpha 的 1px 残噪（alpha≤16 归零）→ 按象限取 alpha bbox → LANCZOS
等比缩放 → 轻微去饱和/冷白平衡/压高光（与宫苑池水、汉白玉色调协调，见 GRADE）→ WebP q92。
不重绘内容、不联网。`--check` 校验尺寸/角落透明/sha256。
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
JOB_ID = "imxvkhayp55e7b6"
OUT_DIR = ROOT / "assets-src" / "cining-polish" / "koi"
MANIFEST = ROOT / ".evidence" / "cining-koi" / "manifest.json"
ALPHA_TRIM = 16
TARGET_H = 200
NAMES = ["红白锦鲤", "橙金锦鲤", "三色锦鲤", "墨锦鲤"]
# 象限顺序：左上、右上、左下、右下
QUADS = [(0, 0), (1024, 0), (0, 1024), (1024, 1024)]
# 轻微调色（2026-12-20，策略同 bridge：降艳度、略压高光、略偏冷白；锦鲤仍是池中亮色点缀）
GRADE = {"desat": 0.86, "cool": (0.995, 1.0, 1.015), "gamma": 1.04, "gain": 0.95}


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def grade_image(im: Image.Image, params: dict) -> Image.Image:
    arr = np.asarray(im.convert("RGBA")).astype(np.float32) / 255.0
    rgb = arr[..., :3]
    lum = rgb @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
    desat = float(params.get("desat", 1.0))
    rgb = lum[..., None] + (rgb - lum[..., None]) * desat
    rgb = np.clip(rgb * np.array(params.get("cool", (1.0, 1.0, 1.0)), dtype=np.float32), 0.0, 1.0)
    rgb = np.power(rgb, float(params.get("gamma", 1.0))) * float(params.get("gain", 1.0))
    out = np.concatenate([np.clip(rgb, 0.0, 1.0), arr[..., 3:4]], axis=-1)
    return Image.fromarray((out * 255.0 + 0.5).astype(np.uint8), "RGBA")


def build(src_root: Path) -> dict:
    src = src_root / JOB_ID / "out" / "img-00.png"
    if not src.exists():
        raise SystemExit(f"缺少源图：{src}")
    im = Image.open(src).convert("RGBA")
    arr = np.array(im)
    arr[:, :, 3] = np.where(arr[:, :, 3] <= ALPHA_TRIM, 0, arr[:, :, 3])
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    assets = []
    for i, (qx, qy) in enumerate(QUADS):
        sub = arr[qy:qy + 1024, qx:qx + 1024]
        ys, xs = np.where(sub[:, :, 3] > 0)
        x0, y0, x1, y1 = int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1
        crop = Image.fromarray(sub[y0:y1, x0:x1], "RGBA")
        w = round(crop.width * TARGET_H / crop.height)
        out = grade_image(crop.resize((w, TARGET_H), Image.LANCZOS), GRADE)
        dst = OUT_DIR / f"koi-{i}.png"
        out.save(dst, "PNG", optimize=True)
        assets.append({
            "index": i, "name": NAMES[i], "quadrant": [qx, qy],
            "srcBoxInQuadrant": [x0, y0, x1, y1],
            "trimmedSize": [crop.width, crop.height],
            "output": f"assets-src/cining-polish/koi/koi-{i}.png",
            "outputSize": [w, TARGET_H], "bytes": dst.stat().st_size, "outputSha256": sha256(dst),
        })
        print(f"[koi] koi-{i} {NAMES[i]}: {crop.width}x{crop.height} → {w}x{TARGET_H}, {dst.stat().st_size} B")
    return {
        "note": "慈宁宫断桥池锦鲤（2026-12-20，替代已删除的南池树倒影）；源图见 docs/ASSET-CREDITS.md §43。",
        "jobId": JOB_ID, "sourceSha256": sha256(src), "sourceSize": [im.width, im.height],
        "grade": GRADE, "generator": "tools/build-cining-koi-assets.py", "assets": assets,
    }


def check(manifest: dict) -> bool:
    ok = True
    for rec in manifest["assets"]:
        dst = ROOT / rec["output"]
        if not dst.exists():
            print(f"[check] missing {dst}")
            ok = False
            continue
        im = Image.open(dst).convert("RGBA")
        a = np.array(im)[:, :, 3]
        corners_clear = bool(a[0, 0] == 0 and a[0, -1] == 0 and a[-1, 0] == 0 and a[-1, -1] == 0)
        good = (list(im.size) == rec["outputSize"] and sha256(dst) == rec["outputSha256"]
                and corners_clear and float((a > 250).mean()) > 0.15)
        print(f"[check] {dst.name}: size={im.size} corners_clear={corners_clear} hash={sha256(dst) == rec['outputSha256']} -> {'OK' if good else 'FAIL'}")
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
    manifest = build(Path(args.src_root))
    MANIFEST.parent.mkdir(parents=True, exist_ok=True)
    MANIFEST.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")
    print(f"[koi] manifest → {MANIFEST.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
