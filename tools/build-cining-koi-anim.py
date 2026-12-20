#!/usr/bin/env python3
"""慈宁宫断桥池锦鲤游动序列帧 → 4 张横向 sprite strip（24 帧/条）。

输入（只读）：四个 MiniMax-H3 序列 job 的本地绿幕抠像帧 `keyed/f00..f23.png`（1080×1080）：
  0 红白 smxvkqehy7e68a6 / 1 橙金 smxvkqei56646fc / 2 三色 smxvkqeicffdb3f / 3 墨鲤 smxvkqeii490073
  （首帧 = 对应锦鲤静图铺纯绿 #00FF00 1080² 画布；`tools/build-cining-koi-assets.py` 曾产出静图切片）

输出：`public/assets/img/map/ch01/cining/koi/koi-swim-{0..3}.webp`
  每张 24 帧横排、单帧 128×176、整张 3072×176（<4096 纹理上限），q92 WebP RGBA；
  `.evidence/cining-koi/anim-manifest.json`（job/帧数/尺寸/字节/sha256）。

处理（确定性、不联网）：
  1. alpha≤8 归零；轻量绿边清理（半透明且 G 明显大于 R/B 的边缘像素，把 G 压到 max(R,B)）；
  2. 逐帧取 alpha>16 的包围盒 → 用**整条统一**的缩放系数 s = min((128-8)/maxW, (176-8)/maxH)
     等比缩放（同一条鱼全程一个比例，不逐帧改大小），包围盒中心对齐到单帧中心（去掉视频里的平移漂移，
     只保留鱼身摆动/伸展）；
  3. 轻微调色（同静图：desat 0.86 / cool(0.995,1.0,1.015) / gamma 1.04 / gain 0.95）；
  4. 拼成 24 帧横条存 WebP q92。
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
SEQ_ROOT = Path.home() / ".dsh" / "game-material-master" / "sequence-jobs"
OUT_DIR = ROOT / "public" / "assets" / "img" / "map" / "ch01" / "cining" / "koi"
MANIFEST = ROOT / ".evidence" / "cining-koi" / "anim-manifest.json"
JOBS = ["smxvkqehy7e68a6", "smxvkqei56646fc", "smxvkqeicffdb3f", "smxvkqeii490073"]
NAMES = ["红白锦鲤", "橙金锦鲤", "三色锦鲤", "墨锦鲤"]
FRAMES = 24
CELL_W, CELL_H = 128, 176
PAD = 4
ALPHA_FLOOR = 8
GRADE = {"desat": 0.86, "cool": (0.995, 1.0, 1.015), "gamma": 1.04, "gain": 0.95}


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def grade_rgba(arr: np.ndarray, params: dict) -> np.ndarray:
    rgb = arr[..., :3] / 255.0
    lum = rgb @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
    desat = float(params["desat"])
    rgb = lum[..., None] + (rgb - lum[..., None]) * desat
    rgb = np.clip(rgb * np.array(params["cool"], dtype=np.float32), 0.0, 1.0)
    rgb = np.power(rgb, float(params["gamma"])) * float(params["gain"])
    out = arr.copy()
    out[..., :3] = np.clip(rgb * 255.0, 0.0, 255.0)
    return out


def load_keyed(path: Path) -> np.ndarray:
    arr = np.array(Image.open(path).convert("RGBA")).astype(np.float32)
    a = arr[..., 3]
    a[a <= ALPHA_FLOOR] = 0.0
    # 轻量绿边清理：只处理半透明边缘像素
    r, g, b = arr[..., 0], arr[..., 1], arr[..., 2]
    greenish = (g > np.maximum(r, b) + 6.0) & (a < 250.0)
    g[greenish] = np.maximum(r[greenish], b[greenish])
    arr[..., 3] = a
    return arr


def build(seq_root: Path) -> dict:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    assets = []
    for i, job in enumerate(JOBS):
        frame_paths = [seq_root / job / "keyed" / f"f{k:02d}.png" for k in range(FRAMES)]
        missing = [str(p) for p in frame_paths if not p.exists()]
        if missing:
            raise SystemExit(f"缺少抠像帧：{missing[:3]}")
        frames = [load_keyed(p) for p in frame_paths]
        boxes = []
        for arr in frames:
            ys, xs = np.where(arr[..., 3] > 16)
            boxes.append((int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1))
        max_w = max(b[2] - b[0] for b in boxes)
        max_h = max(b[3] - b[1] for b in boxes)
        s = min((CELL_W - 2 * PAD) / max_w, (CELL_H - 2 * PAD) / max_h)
        strip = Image.new("RGBA", (FRAMES * CELL_W, CELL_H), (0, 0, 0, 0))
        for k, (arr, box) in enumerate(zip(frames, boxes)):
            x0, y0, x1, y1 = box
            crop = arr[y0:y1, x0:x1]
            w = max(1, round((x1 - x0) * s))
            h = max(1, round((y1 - y0) * s))
            im = Image.fromarray(np.clip(crop, 0, 255).astype(np.uint8), "RGBA").resize((w, h), Image.LANCZOS)
            g = grade_rgba(np.array(im).astype(np.float32), GRADE)
            cell = Image.new("RGBA", (CELL_W, CELL_H), (0, 0, 0, 0))
            cell.alpha_composite(Image.fromarray(np.clip(g, 0, 255).astype(np.uint8), "RGBA"),
                                 ((CELL_W - w) // 2, (CELL_H - h) // 2))
            strip.alpha_composite(cell, (k * CELL_W, 0))
        dst = OUT_DIR / f"koi-swim-{i}.webp"
        strip.save(dst, "WEBP", quality=92, method=6, lossless=False)
        rec = {
            "index": i, "name": NAMES[i], "sequenceJobId": job, "frames": FRAMES,
            "frame": [CELL_W, CELL_H], "maxSourceExtent": [max_w, max_h], "scale": round(s, 5),
            "output": f"public/assets/img/map/ch01/cining/koi/koi-swim-{i}.webp",
            "outputSize": [FRAMES * CELL_W, CELL_H], "bytes": dst.stat().st_size, "outputSha256": sha256(dst),
        }
        assets.append(rec)
        print(f"[koi-anim] {dst.name}: {FRAMES}×{CELL_W}×{CELL_H} = {rec['outputSize']} ({rec['bytes']} B) scale={s:.4f}")
    return {
        "note": "慈宁宫断桥池锦鲤游动序列（2026-12-20，MiniMax-H3 优云智算 → 24 帧抠像 → sprite strip）。来源见 docs/ASSET-CREDITS.md §43。",
        "generator": "tools/build-cining-koi-anim.py", "grade": GRADE, "assets": assets,
    }


def check(manifest: dict) -> bool:
    ok = True
    for rec in manifest["assets"]:
        dst = ROOT / rec["output"]
        if not dst.exists():
            print(f"[check] missing {dst}")
            ok = False
            continue
        im = Image.open(dst)
        good = (list(im.size) == rec["outputSize"] and sha256(dst) == rec["outputSha256"]
                and im.format == "WEBP" and im.mode == "RGBA")
        print(f"[check] {dst.name}: size={im.size} mode={im.mode} format={im.format} hash={sha256(dst) == rec['outputSha256']} -> {'OK' if good else 'FAIL'}")
        ok = ok and good
    return ok


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true")
    ap.add_argument("--seq-root", default=str(SEQ_ROOT))
    args = ap.parse_args()
    if args.check:
        if not MANIFEST.exists():
            print(f"[check] missing manifest: {MANIFEST}")
            return 1
        return 0 if check(json.loads(MANIFEST.read_text())) else 1
    manifest = build(Path(args.seq_root))
    MANIFEST.parent.mkdir(parents=True, exist_ok=True)
    MANIFEST.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")
    print(f"[koi-anim] manifest → {MANIFEST.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
