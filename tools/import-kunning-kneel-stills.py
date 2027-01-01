#!/usr/bin/env python3
"""把游戏素材大师的八方向跪迎贴图搬进仓库（邮件 uid=297）。

输入：本机 `~/.dsh/game-material-master/projects/<id>/images/*.png`（sprites 转圈截帧，绿幕）
项目：
  - 金吾卫跪迎：pmycgat59be4e92（image 跪迎源图 job imycg7wuh104ddc）
  - 太监跪迎  ：pmycgat5j991f28（image 跪迎源图 job imycg7wuq6cde1d）
输出：
  - public/assets/img/character/kunning/kneel/{guard,eunuch}_{dir}.png  224×400 RGBA
  - assets-src/kunning/kneel/raw/green/<kind>_<key>.png                中间绿幕原图（raw/ 已 gitignore）
  - assets-src/kunning/kneel/manifest.json                             参数 / 度量 / sha256

规格与站立统一：画布 224×400，底边 394，水平中心 112；缩放按「头宽与站立一致」求一个
全角色统一的 scale（同一段转圈视频 8 个方向同一比例），所以跪姿矮下去了但头没有变小。
渲染时沿用站立 `castScale(cast, dir)`，不另算缩放。

用法：python3 tools/import-kunning-kneel-stills.py [--apply]
      不带 --apply 只打印度量、不写文件。
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import shutil
import subprocess
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
OUT_DIR = ROOT / "public/assets/img/character/kunning/kneel"
SRC_DIR = ROOT / "assets-src/kunning/kneel"
GREEN_DIR = SRC_DIR / "raw" / "green"
TURN_FRAMES_DIR = SRC_DIR / "raw" / "turn-frames"
TURN_MAP_PATH = SRC_DIR / "turn-map.json"
PROJECTS = {
    "guard": os.environ.get("GMM_KNEEL_GUARD_PROJECT", "pmycgat59be4e92"),
    "eunuch": os.environ.get("GMM_KNEEL_EUNUCH_PROJECT", "pmycgat5j991f28"),
}
IMAGE_JOBS = {"guard": "imycg7wuh104ddc", "eunuch": "imycg7wuq6cde1d"}
STANDING = {
    "guard": ROOT / "public/assets/img/character/ch01/kitchen/guard/guard_down.png",
    "eunuch": ROOT / "public/assets/img/character/ch01/kitchen/eunuch/eunuch_down.png",
}
DIRECTIONS = {
    "down": "front",
    "down_left": "downLeft",
    "left": "left",
    "up_left": "upLeft",
    "up": "back",
    "up_right": "upRight",
    "right": "right",
    "down_right": "downRight",
}
CANVAS = (224, 400)
FIGURE_BOTTOM = 394
CENTER_X = 112
KEY_LOW = 14.0
KEY_HIGH = 80.0
DESPILL = 0.65
MIN_FIGURE_HEIGHT = 120
MAX_FIGURE_HEIGHT = 330


def gmm_projects_dir() -> Path:
    return Path.home() / ".dsh/game-material-master/projects"


def key_frame(rgb: np.ndarray) -> np.ndarray:
    """绿幕软 alpha + despill（与 tools/import-oldmai-turn-stills.py 同一口径）。"""
    rgb = rgb.astype(np.float32).copy()
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    greenness = g - np.maximum(r, b)
    alpha = np.clip((KEY_HIGH - greenness) / (KEY_HIGH - KEY_LOW) * 255.0, 0, 255)
    spill = np.clip(greenness, 0, None)
    rgb[..., 1] = np.clip(g - spill * DESPILL, 0, 255)
    return np.dstack([rgb, alpha]).astype(np.uint8)


def content_bbox(alpha: np.ndarray, threshold: int = 8) -> tuple[int, int, int, int]:
    ys, xs = np.where(alpha > threshold)
    if len(xs) == 0:
        raise SystemExit("空图：alpha 全透明")
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1


def head_width(rgba: np.ndarray) -> int:
    """头顶 30% 区域的最大宽度（头盔/帽子+脸）：用来求与站立一致的缩放。"""
    alpha = rgba[..., 3]
    x0, y0, x1, y1 = content_bbox(alpha, 128)
    band = alpha[y0 : y0 + max(1, int(round((y1 - y0) * 0.30))), x0:x1]
    _, xs = np.where(band > 128)
    if len(xs) == 0:
        return 0
    return int(xs.max() - xs.min() + 1)


def standing_head_width(path: Path) -> int:
    img = Image.open(path).convert("RGBA")
    return head_width(np.asarray(img))


def load_keyed(path: Path) -> np.ndarray:
    img = Image.open(path).convert("RGBA")
    frame = np.asarray(img)
    # sprite 转圈截帧是绿幕 RGB(A)；透明像素不参与 key。
    if frame.shape[2] == 4 and frame[..., 3].min() < 250:
        return frame
    return key_frame(frame[..., :3])


def load_turn_map() -> dict:
    """朝向 → 32 等分帧序号 / 水平镜像（人工按 turn.mp4 核对，见 turn-map.json）。"""
    if not TURN_MAP_PATH.is_file():
        raise SystemExit(f"缺少朝向帧映射：{TURN_MAP_PATH}")
    return json.loads(TURN_MAP_PATH.read_text(encoding="utf-8"))


def parse_dir_spec(spec) -> tuple[int, bool, str | None]:
    """turn-map.json 的单向规格：兼容旧的纯帧号，也支持 {frame, mirror?, mirrorOf?}。

    太监 turn.mp4 只向右转、没有朝左帧，所以 left 类方向必须显式标 mirror:true，
    从对应朝右帧水平镜像派生（manifest 会记录 mirrored / mirrorOf，护栏锁定）。
    """
    if isinstance(spec, dict):
        frame = int(spec["frame"])
        mirror = spec.get("mirror", False) is True
        mirror_of = spec.get("mirrorOf")
        return frame, mirror, (str(mirror_of) if mirror_of else None)
    return int(spec), False, None


def ensure_turn_frames(kind: str, pid: str) -> None:
    """把 turn.mp4 抽成 32 张等分帧（只首次；raw/ 已 gitignore）。

    转圈视频前后有静止头/尾帧、旋转不均匀，默认等间隔取 8 帧会配错朝向；
    这里抽全 32 帧后按 turn-map.json 的序号取帧。f01.png = idx0。
    """
    out_dir = TURN_FRAMES_DIR / kind
    if len(list(out_dir.glob("f*.png"))) >= 32:
        return
    out_dir.mkdir(parents=True, exist_ok=True)
    mp4 = gmm_projects_dir() / pid / "videos" / "turn.mp4"
    if not mp4.is_file():
        raise SystemExit(f"找不到转圈视频：{mp4}")
    probe = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(mp4)],
        check=True, capture_output=True, text=True,
    )
    duration = float(probe.stdout.strip())
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-i", str(mp4),
         "-vf", f"fps=32/{duration}", "-frames:v", "32", str(out_dir / "f%02d.png")],
        check=True,
    )


def fit_kneel(rgba: np.ndarray, scale: float) -> tuple[Image.Image, dict]:
    box = content_bbox(rgba[..., 3])
    x0, y0, x1, y1 = box
    crop = Image.fromarray(rgba[y0:y1, x0:x1], "RGBA")
    new_w = max(1, round(crop.width * scale))
    new_h = max(1, round(crop.height * scale))
    resized = crop.resize((new_w, new_h), Image.Resampling.LANCZOS)
    if new_w > CANVAS[0] - 2:
        raise SystemExit(f"缩放后内容宽 {new_w} 超过画布 {CANVAS[0]}（x={scale}）")
    if not (MIN_FIGURE_HEIGHT <= new_h <= MAX_FIGURE_HEIGHT):
        raise SystemExit(f"缩放后人物高 {new_h} 不在合理区间（x={scale}）")
    canvas = Image.new("RGBA", CANVAS, (0, 0, 0, 0))
    px = CENTER_X - new_w // 2
    py = FIGURE_BOTTOM - new_h
    canvas.alpha_composite(resized, (px, py))
    return canvas, {
        "width": CANVAS[0],
        "height": CANVAS[1],
        "figureWidth": new_w,
        "figureHeight": new_h,
        "bboxBottom": py + new_h,
        "bboxCenterX": px + new_w // 2,
    }


def sha256_of(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--apply", action="store_true", help="写入成品与清单（默认只打印度量）")
    args = ap.parse_args()

    projects_dir = gmm_projects_dir()
    turn_map = load_turn_map()
    manifest: dict = {
        "mail": 297,
        "generator": {
            "tool": "game_material",
            "imageJobs": IMAGE_JOBS,
            "spriteProjects": PROJECTS,
        },
        "canvas": {"width": CANVAS[0], "height": CANVAS[1], "bottom": FIGURE_BOTTOM, "centerX": CENTER_X},
        "keying": {"keyLow": KEY_LOW, "keyHigh": KEY_HIGH, "despill": DESPILL, "background": "#00FF00"},
        "kinds": {},
        "files": {},
        "turnFrameMap": {k: turn_map[k] for k in ("guard", "eunuch")},
    }
    if args.apply:
        OUT_DIR.mkdir(parents=True, exist_ok=True)
        GREEN_DIR.mkdir(parents=True, exist_ok=True)

    for kind in ("guard", "eunuch"):
        pid = PROJECTS[kind]
        img_dir = projects_dir / pid / "images"
        if not img_dir.is_dir():
            raise SystemExit(f"找不到 sprite 项目图片目录：{img_dir}")
        ensure_turn_frames(kind, pid)
        frame_dir = TURN_FRAMES_DIR / kind
        dir_frames: dict = turn_map[kind]
        missing = [d for d in DIRECTIONS if d not in dir_frames]
        if missing:
            raise SystemExit(f"turn-map.json 缺少 {kind} 的方向：{missing}")
        specs = {d: parse_dir_spec(dir_frames[d]) for d in DIRECTIONS}
        # 同帧 + 同镜像 才算重复；同帧一正一镜像（left 由 right 镜像）是预期的合法用法。
        picked_pairs = [(idx, mirror) for idx, mirror, _ in specs.values()]
        if len(set(picked_pairs)) != len(picked_pairs):
            raise SystemExit(f"turn-map.json 的 {kind} 方向帧规格（帧号+镜像）有重复：{dir_frames}")
        for d, (_, mirror, mirror_of) in specs.items():
            if mirror and (not mirror_of or '.' in d or 'left' not in d):
                raise SystemExit(f"turn-map.json 的 {kind} {d} 用了镜像但来源方向不合法：mirrorOf={mirror_of}")
            if mirror_of:
                src_dir = specs[mirror_of]
                if src_dir[0] != specs[d][0]:
                    raise SystemExit(f"turn-map.json 的 {kind} {d} 镜像来源帧号与 mirrorOf={mirror_of} 不一致")
        down_idx, down_mirror, _ = specs["down"]
        if down_mirror:
            raise SystemExit(f"turn-map.json 的 {kind} 正面 down 不允许镜像")
        front_path = frame_dir / f"f{down_idx + 1:02d}.png"
        if not front_path.is_file():
            raise SystemExit(f"找不到转圈正面帧：{front_path}")
        front = load_keyed(front_path)
        stand_hw = standing_head_width(STANDING[kind])
        kneel_hw = head_width(front)
        if kneel_hw <= 0:
            raise SystemExit(f"{kind} 正面图头宽为 0")
        scale = stand_hw / kneel_hw
        entry = {
            "standingHeadWidth": stand_hw,
            "kneelHeadWidth": kneel_hw,
            "scale": round(scale, 6),
            "dirs": {},
        }
        for out_dir, gmm_key in DIRECTIONS.items():
            idx, mirror, mirror_of = specs[out_dir]
            src = frame_dir / f"f{idx + 1:02d}.png"
            if not src.is_file():
                raise SystemExit(f"缺少转圈帧：{src}")
            rgba = load_keyed(src)
            if mirror:
                rgba = np.ascontiguousarray(rgba[:, ::-1, :])
            canvas, metrics = fit_kneel(rgba, scale)
            out_name = f"{kind}_{out_dir}.png"
            out_path = OUT_DIR / out_name
            key = f"img.char.kunning.kneel_{kind}_{out_dir}"
            url = f"assets/img/character/kunning/kneel/{out_name}"
            entry["dirs"][out_dir] = {
                "key": key, "url": url, "turnFrameIndex": idx, "mirrored": mirror,
                **({"mirrorOf": mirror_of} if mirror_of else {}),
                **metrics, "bytes": 0,
            }
            print(f"{kind:6s} {out_dir:10s} figure={metrics['figureWidth']}x{metrics['figureHeight']} "
                  f"bottom={metrics['bboxBottom']} cx={metrics['bboxCenterX']} scale={scale:.4f} idx={idx}"
                  f"{' MIRROR←' + mirror_of if mirror else ''}")
            if args.apply:
                canvas.save(out_path, optimize=True)
                shutil.copyfile(src, GREEN_DIR / f"{kind}_{gmm_key}.png")
                entry["dirs"][out_dir]["bytes"] = out_path.stat().st_size
                manifest["files"][url] = {
                    "sha256": sha256_of(out_path),
                    "bytes": out_path.stat().st_size,
                }
        manifest["kinds"][kind] = entry

    if args.apply:
        manifest["prompts"] = {
            "image": {
                "guard": "参考图中的 Q 版三头身禁军金吾卫…把姿态改为【双膝跪地跪迎】…纯绿色绿幕背景 #00FF00…（完整原文见 .evidence/email/297/doc-notes.md）",
                "eunuch": "参考图中的 Q 版三头身清宫太监…把姿态改为【双膝跪地跪迎】…纯绿色绿幕背景 #00FF00…（完整原文见 .evidence/email/297/doc-notes.md）",
            },
            "turn": "Q 版三头身…双膝跪地跪迎…原地绕自身竖直轴匀速旋转满一整圈（360 度）…不要站起/行走/摆手…（完整原文见 .evidence/email/297/doc-notes.md）",
        }
        (SRC_DIR / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(f"wrote {len(manifest['files'])} files → {OUT_DIR}")
    else:
        print(json.dumps(manifest["kinds"], ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
