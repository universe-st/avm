#!/usr/bin/env python3
"""御膳房八方向素材的「朝向校准」工具（2026-12-08 邮件 252）。

## 为什么要这个工具

uid=252 用户原话：「你这里明显人物的姿态是往左上走而不是右上走的。」
（指 `old_mai_walk_up_right` —— 朝东北走时屏幕上的人明显是往西北走。）

根因不是缩放、也不是白边：**八个文件里的画和文件名对不上**。这批八方向素材是
「转圈视频按 8 个等分点抽帧」出来的，抽帧相位歪了，于是 `left`/`right` 里的侧面
被对调、`up_left` 里放了一张「朝右的正面 3/4」、`up_right` 里放的其实是
「朝左的背 3/4」；四个斜向没有一张是真的斜向，`down_left` 和 `down` 几乎逐像素相同。

## 判据（不靠肉眼，全部可复现）

老麦脸上有一块**白色脸谱 + 红鼻**，这两样是天然的朝向标尺：

1. `face_px`：头部带（内容上 45%）里「白但不透明」的像素数 —— 越正面越多、越背对越少。
   实测（still，`down` = 3088）：`up_right` 214 < `up` 524 < `left`=`right` 1561
   < `up_left` 2033 < `down` 3088。八向排序必须是**单调**的，这就是「越转越背」。
2. `face_dx`：白脸质心相对**头部剪影中心**的水平偏置（按头宽归一化）——
   朝哪侧，白脸就被挤到哪侧：朝左为负、朝右为正。
   实测 `right`（内容其实是朝左侧面）-0.091、`up_left`（内容是朝右 3/4）+0.056。
3. 镜像：`left` 与 `right`、`up_left` 与 `up_right` 必须是**水平镜像**关系
   （`corr(A, mirror(B)) > corr(A, B)`）。

白脸量排出「越转越背」、偏置符号排出「朝左还是朝右」，两者一交叉就能确定 8 张图各自
朝哪 —— `up_right` 的白脸量最小（最背）却偏置为负（朝左），矛盾 → 它就是「往左上走」。

## 校准做法

不重新生成、不重编码丢画质：**换槽位 + 水平镜像**。行走 sheet 是 20 帧并排，
必须**逐帧**镜像再拼回去（整张镜像会把帧序也翻过来）。
`--apply` 写回 PNG（无损）与 webp（quality=92，与 `repair-kitchen-walk-assets.py` 同参数）。
镜像不改变包围盒，所以 `heightByDir` / `walkHeightByDir`（老麦全 371）与
`walkFrameWidth=200` 都不用动。

## 用法

    python3 tools/calibrate-kitchen-dirs.py --check            # 人读
    python3 tools/calibrate-kitchen-dirs.py --check --json     # 给 test/kitchen-dir-facing.test.ts
    python3 tools/calibrate-kitchen-dirs.py --apply            # 写回素材
    python3 tools/calibrate-kitchen-dirs.py --self-test --json # 反向证明：错位素材会被判红
    python3 tools/calibrate-kitchen-dirs.py --audit --json     # 其它角色只量不改
"""

from __future__ import annotations

import argparse
import json
import sys
from dataclasses import dataclass
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
CAST_DIR = ROOT / "public" / "assets" / "img" / "character" / "ch01" / "kitchen"

DIRS = ["down", "up", "left", "right", "down_left", "down_right", "up_left", "up_right"]

WALK_FRAME_WIDTH = 200     # 老麦：见 src/assets/keys.ts 的 walkFrameWidth
WALK_FRAME_COUNT = 20
WEBP_QUALITY = 92          # 与 repair-kitchen-walk-assets.py 一致，别用无损（体积 ×3）
# 相邻两档白脸量至少要差这么多倍，否则认为「两个方向其实是同一张图」。
FACE_STEP = 1.12

# ---------------------------------------------------------------- 校准表
#
# 语义：**逻辑方向 ← 源文件内容**（`mirror=True` 取水平镜像）。
# 每一行都由下面的实测推出来，原始内容清单：
#
#   down      正面
#   left      正面（和 down 只差 10k 像素、占 7%，就是同一张）
#   down_left 正面（同上）
#   down_right 正面，略微偏转（白脸 dx -0.014 —— 偏的是**左**，方向反了）
#   up_left   朝右的正面 3/4   ← 这才是「右下」该用的图
#   right     朝左侧面        ← 这才是「左」该用的图
#   up        朝右的背 3/4，白脸 524
#   up_right  朝左的背 3/4，白脸 214（最接近正背）
#
CALIBRATION: dict[str, dict[str, tuple[str, bool]]] = {
    "old_mai": {
        "down": ("down", False),
        # 「上」要最接近正背：up_right 的白脸只剩 214px（up 是 524），居中程度最好。
        "up": ("up_right", False),
        # 左上 / 右上 = 同一张「朝右的背 3/4」与它的镜像 → 严格互为镜像。
        "up_left": ("up", True),
        "up_right": ("up", False),
        # 左右侧面：`right` 文件里其实是朝左的侧面，换给 left；镜像一份给 right。
        "left": ("right", False),
        "right": ("right", True),
        # 正面斜向：`up_left` 文件里其实是「朝右的正面 3/4」，镜像一份给左下。
        "down_left": ("up_left", True),
        "down_right": ("up_left", False),
    },
}


# ---------------------------------------------------------------- 度量
def load_rgba(path: Path) -> np.ndarray:
    return np.asarray(Image.open(path).convert("RGBA"), dtype=np.int16)


def frame_bbox(alpha: np.ndarray) -> tuple[int, int, int, int] | None:
    solid = alpha > 200
    if not solid.any():
        return None
    ys, xs = np.nonzero(solid)
    return int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())


def face_metrics(a: np.ndarray) -> dict:
    """头部带里的「白脸谱」面积与水平偏置（老麦专用判据，见模块 docstring）。"""
    alpha = a[..., 3]
    box = frame_bbox(alpha)
    if box is None:
        return {"face_px": 0, "face_dx": 0.0, "head_w": 0}
    x0, y0, x1, y1 = box
    head_end = y0 + int(0.45 * (y1 - y0)) + 1
    band = np.zeros(alpha.shape, dtype=bool)
    band[y0:head_end, x0:x1 + 1] = True
    band &= alpha > 200
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    mx = np.maximum(np.maximum(r, g), b)
    mn = np.minimum(np.minimum(r, g), b)
    white = band & (mn > 200) & ((mx - mn) < 30)
    by, bx = np.nonzero(band)
    head_cx = float(bx.mean()) if len(bx) else 0.0
    head_w = int(bx.max() - bx.min() + 1) if len(bx) else 0
    dx = 0.0
    if white.any():
        _, wx = np.nonzero(white)
        dx = (float(wx.mean()) - head_cx) / max(head_w, 1)
    return {"face_px": int(white.sum()), "face_dx": round(dx, 4), "head_w": head_w}


def thumb(a: np.ndarray, size: tuple[int, int] = (48, 84)) -> np.ndarray:
    """缩略特征（alpha 预乘到黑底，避免透明处的颜色干扰），用于镜像相关性。"""
    rgb = a[..., :3].astype(np.float32)
    alpha = a[..., 3:4].astype(np.float32) / 255.0
    pre = (rgb * alpha).astype(np.uint8)
    image = Image.fromarray(np.dstack([pre, (alpha[..., 0] * 255).astype(np.uint8)]), "RGBA")
    small = np.asarray(image.resize(size, Image.BILINEAR), dtype=np.float32).reshape(-1)
    small = small - small.mean()
    norm = float(np.linalg.norm(small))
    return small / (norm if norm else 1.0)


def corr(a: np.ndarray, b: np.ndarray) -> float:
    return round(float(a @ b), 4)


# ---------------------------------------------------------------- 素材路径 / 读写
def still_path(slug: str, direction: str) -> Path:
    return CAST_DIR / slug / f"{slug}_{direction}.png"


def walk_path(slug: str, direction: str) -> Path:
    return CAST_DIR / slug / f"{slug}_walk_{direction}.webp"


def read_still_source(path: Path, mirror: bool) -> Image.Image:
    image = Image.open(path).convert("RGBA")
    return image.transpose(Image.FLIP_LEFT_RIGHT) if mirror else image


def read_walk_source(path: Path, mirror: bool) -> Image.Image:
    """行走 sheet 必须**逐帧**镜像：整张镜像会把 20 帧的顺序也翻过来。"""
    sheet = Image.open(path).convert("RGBA")
    if sheet.width != WALK_FRAME_WIDTH * WALK_FRAME_COUNT:
        raise SystemExit(f"{path} 宽 {sheet.width} ≠ {WALK_FRAME_WIDTH}×{WALK_FRAME_COUNT}")
    out = Image.new("RGBA", sheet.size, (0, 0, 0, 0))
    for index in range(WALK_FRAME_COUNT):
        box = (index * WALK_FRAME_WIDTH, 0, (index + 1) * WALK_FRAME_WIDTH, sheet.height)
        frame = sheet.crop(box)
        if mirror:
            frame = frame.transpose(Image.FLIP_LEFT_RIGHT)
        out.paste(frame, (index * WALK_FRAME_WIDTH, 0))
    return out


def apply_calibration(slug: str, force: bool = False) -> list[str]:
    table = CALIBRATION[slug]
    # 幂等保护：这套映射**不是幂等的**（left←right、right←mirror(right)），
    # 连跑两次会把已经校准好的图再翻一遍。所以先体检，已经自洽就拒绝执行。
    if not force:
        current = check_reports(slug, collect_files(slug), source="preflight")
        if not current["problems"]:
            raise SystemExit(
                f"{slug} 的 8 方向已经自洽，不需要再校准（连跑两次会翻坏）。要强制重跑加 --force。"
            )
    # 先把 8 个方向的源全部读进内存，再写回 —— 否则 swap 会互相覆盖。
    stills: dict[str, Image.Image] = {}
    walks: dict[str, Image.Image] = {}
    for direction in DIRS:
        source, mirror = table[direction]
        stills[direction] = read_still_source(still_path(slug, source), mirror)
        walks[direction] = read_walk_source(walk_path(slug, source), mirror)
    written: list[str] = []
    for direction in DIRS:
        stills[direction].save(still_path(slug, direction), "PNG")
        walks[direction].save(walk_path(slug, direction), "WEBP", quality=WEBP_QUALITY, method=6)
        written.append(f"{slug}_{direction}.png + {slug}_walk_{direction}.webp")
    return written


# ---------------------------------------------------------------- 检查
@dataclass
class DirReport:
    direction: str
    face_px: int
    face_dx: float
    walk_face_px: int
    walk_face_dx: float


def measure(direction: str, still: np.ndarray, walk_frame: np.ndarray) -> DirReport:
    sm = face_metrics(still)
    wm = face_metrics(walk_frame)
    return DirReport(direction, sm["face_px"], sm["face_dx"], wm["face_px"], wm["face_dx"])


def collect_files(slug: str) -> dict[str, DirReport]:
    reports = {}
    for direction in DIRS:
        sheet = load_rgba(walk_path(slug, direction))
        reports[direction] = measure(direction, load_rgba(still_path(slug, direction)), sheet[:, 0:WALK_FRAME_WIDTH])
    return reports


# 「越转越背」的严格排序：从左到右白脸量必须单步变大（≥ FACE_STEP 倍）。
# up_left / up_right 与 left / right 是镜像对，值应当相同，所以并成一档比较。
FACE_LADDER: list[tuple[str, tuple[str, ...]]] = [
    ("上半背对", ("up",)),
    ("左上/右上背 3/4", ("up_left", "up_right")),
    ("左/右侧面", ("left", "right")),
    ("左下/右下正面 3/4", ("down_left", "down_right")),
    ("正面", ("down",)),
]


def check_reports(slug: str, reports: dict[str, DirReport], source: str = "files") -> dict:
    problems: list[str] = []

    def value(direction: str, walking: bool) -> int:
        return reports[direction].walk_face_px if walking else reports[direction].face_px

    for walking, label in ((False, "still"), (True, "walk")):
        ladder = [(name, min(value(d, walking) for d in dirs), max(value(d, walking) for d in dirs)) for name, dirs in FACE_LADDER]
        for index in range(1, len(ladder)):
            previous = ladder[index - 1]
            current = ladder[index]
            if current[1] < previous[2] * FACE_STEP:
                problems.append(
                    f"{slug} ({label}) 白脸量没有单步变大：{previous[0]} {previous[1]}..{previous[2]} → "
                    f"{current[0]} {current[1]}..{current[2]}（应 ≥ {previous[2] * FACE_STEP:.0f}）"
                )
        # 镜像对：两张图的白脸量应当接近（同一张图的正反）
        for a, b in (("left", "right"), ("up_left", "up_right"), ("down_left", "down_right")):
            va, vb = value(a, walking), value(b, walking)
            if max(va, vb) > max(min(va, vb), 1) * 1.25 + 40:
                problems.append(f"{slug} ({label}) {a}/{b} 白脸量差太多（{va} vs {vb}），不像镜像对")

    # 白脸偏置的符号 = 朝向侧（朝左为负、朝右为正）
    for direction in ("left", "down_left", "up_left"):
        if reports[direction].face_dx > -0.02:
            problems.append(f"{slug}_{direction}: 白脸偏置 {reports[direction].face_dx:+.3f} 不偏左（应朝左）")
    for direction in ("right", "down_right", "up_right"):
        if reports[direction].face_dx < 0.02:
            problems.append(f"{slug}_{direction}: 白脸偏置 {reports[direction].face_dx:+.3f} 不偏右（应朝右）")

    # 镜像关系：left ≈ mirror(right)、up_left ≈ mirror(up_right)
    mirrors = {}
    for a, b in (("left", "right"), ("up_left", "up_right")):
        ta = thumb(load_rgba(still_path(slug, a)))
        tb = load_rgba(still_path(slug, b))
        direct = corr(ta, thumb(tb))
        mirrored = corr(ta, thumb(tb[:, ::-1]))
        mirrors[f"{a}:{b}"] = {"direct": direct, "mirror": mirrored}
        if mirrored <= direct + 0.02:
            problems.append(f"{slug} {a}/{b}: 不是镜像关系（direct {direct} vs mirror {mirrored}）")

    return {
        "slug": slug,
        "source": source,
        "directions": {
            direction: {
                "facePx": report.face_px,
                "faceDx": report.face_dx,
                "walkFacePx": report.walk_face_px,
                "walkFaceDx": report.walk_face_dx,
            }
            for direction, report in reports.items()
        },
        "mirrors": mirrors,
        "problems": problems,
    }


def self_test(slug: str) -> dict:
    """模拟「把错位素材塞回去」：左右/斜向的白脸量对调后，判定必须报红。

    做法：拿**当前（已校准）**的素材，把 up_left/up_right 与 left/right 对调成
    「up_right 是最背但偏左」的旧状态，再跑一遍判定 —— 这正是邮件 252 报的画面。
    """
    reports = collect_files(slug)
    swapped = {
        "left": reports["right"],
        "right": reports["left"],
        "up_left": reports["up_right"],
        "up_right": reports["up_left"],
        # 旧素材的四个斜向都不是斜向：down_left 退回正面（白脸量 = down）
        "down_left": DirReport("down_left", reports["down"].face_px, reports["down"].face_dx,
                               reports["down"].walk_face_px, reports["down"].walk_face_dx),
        "down_right": DirReport("down_right", reports["down"].face_px, reports["down"].face_dx,
                                reports["down"].walk_face_px, reports["down"].walk_face_dx),
    }
    for direction in ("down", "up"):
        swapped[direction] = reports[direction]
    result = check_reports(slug, swapped, source="regressed(swapped left/right + flat diagonals)")
    return {"slug": slug, "problems": result["problems"], "detected": bool(result["problems"])}


# ---------------------------------------------------------------- 其它角色审计
AUDIT_SLUGS = ["old_mai", "old_ken", "cook", "eunuch", "guard"]


def audit() -> dict:
    """只量不改：每个角色的白脸量/偏置、三对方向的镜像相关性、近重复方向、自镜像对称度。

    白脸判据只对「脸上涂白」的老麦成立；其它角色看后面四项结构指标：
    - `pairs`：镜像对（左/右、左上/右上、左下/右下）里 mirror 相关要明显高于 direct；
    - `duplicates`：两个方向的白值逐像素平均差 < 6 且差异像素 < 12% → 基本是同一张图（错位/重抽的典型症状）；
    - `selfMirror`：单张图与自己镜像的相关性，越接近 1 越「中性」（正背/正面）。
    """
    out: dict[str, dict] = {}
    for slug in AUDIT_SLUGS:
        if not still_path(slug, "down").exists():
            continue
        entry: dict = {"slug": slug}
        images = {direction: load_rgba(still_path(slug, direction)) for direction in DIRS}
        try:
            reports = collect_files(slug)
            entry["facePx"] = {d: reports[d].face_px for d in DIRS}
            entry["faceDx"] = {d: reports[d].face_dx for d in DIRS}
            entry["walkFacePx"] = {d: reports[d].walk_face_px for d in DIRS}
        except Exception as error:  # noqa: BLE001 - 审计不该因为一个角色炸掉
            entry["faceError"] = str(error)
        pairs = {}
        for a, b in (("left", "right"), ("up_left", "up_right"), ("down_left", "down_right")):
            ta, tb = thumb(images[a]), images[b]
            pairs[f"{a}:{b}"] = {"direct": corr(ta, thumb(tb)), "mirror": corr(ta, thumb(tb[:, ::-1]))}
        entry["pairs"] = pairs
        duplicates = []
        for index, a in enumerate(DIRS):
            for b in DIRS[index + 1:]:
                diff = np.abs(images[a].astype(np.int32) - images[b].astype(np.int32))
                mean = float(diff.mean())
                changed = float((diff.max(axis=2) > 12).mean())
                if mean < 6.0 and changed < 0.12:
                    duplicates.append({"pair": f"{a}:{b}", "meanDiff": round(mean, 2), "changedPx": round(changed, 3)})
        entry["duplicates"] = duplicates
        entry["selfMirror"] = {
            direction: corr(thumb(images[direction]), thumb(images[direction][:, ::-1])) for direction in DIRS
        }
        out[slug] = entry
    return {"audit": out}


# ---------------------------------------------------------------- CLI
def main() -> int:
    parser = argparse.ArgumentParser(description="御膳房八方向素材朝向校准")
    parser.add_argument("--check", action="store_true", help="检查朝向是否自洽（默认）")
    parser.add_argument("--apply", action="store_true", help="按校准表重写素材")
    parser.add_argument("--self-test", action="store_true", help="反向证明：错位素材会被判红")
    parser.add_argument("--audit", action="store_true", help="其它角色只量不改")
    parser.add_argument("--json", action="store_true", help="只输出一行 JSON")
    parser.add_argument("--slug", default="old_mai")
    parser.add_argument("--force", action="store_true", help="--apply 时跳过幂等保护")
    args = parser.parse_args()

    if args.apply:
        written = apply_calibration(args.slug, force=args.force)
        print(json.dumps({"applied": written}, ensure_ascii=False) if args.json else "\n".join(written))
        return 0

    if args.self_test:
        payload = self_test(args.slug)
        if args.json:
            print(json.dumps(payload, ensure_ascii=False))
        else:
            print(f"错位素材检出：{payload['detected']}")
            for problem in payload["problems"]:
                print("  -", problem)
        return 0 if payload["detected"] else 1

    if args.audit:
        payload = audit()
        if args.json:
            print(json.dumps(payload, ensure_ascii=False))
        else:
            for slug, entry in payload["audit"].items():
                if "error" in entry:
                    print(f"{slug}: ERROR {entry['error']}")
                    continue
                print(f"== {slug}")
                print("   facePx    :", ", ".join(f"{d}={entry['facePx'][d]}" for d in DIRS))
                print("   walkFacePx:", ", ".join(f"{d}={entry['walkFacePx'][d]}" for d in DIRS))
                print("   faceDx    :", ", ".join(f"{d}={entry['faceDx'][d]:+.3f}" for d in DIRS))
                for pair, value in entry["pairs"].items():
                    mark = "MIRROR ok" if value["mirror"] > value["direct"] + 0.02 else "NOT mirror"
                    print(f"   {pair:>22} direct={value['direct']:.3f} mirror={value['mirror']:.3f} {mark}")
                symmetric = ", ".join(f"{d}={entry['selfMirror'][d]:.3f}" for d in DIRS)
                print(f"   selfMirror: {symmetric}")
                if entry["duplicates"]:
                    for item in entry["duplicates"]:
                        print(
                            f"   !! 近重复 {item['pair']}: meanDiff={item['meanDiff']} "
                            f"changedPx={item['changedPx'] * 100:.1f}%"
                        )
                else:
                    print("   duplicates: 无")
        return 0

    report = check_reports(args.slug, collect_files(args.slug))
    payload = {"reports": [report], "violations": report["problems"]}
    if args.json:
        print(json.dumps(payload, ensure_ascii=False))
    else:
        print(f"== {args.slug} ({report['source']})")
        for direction in DIRS:
            entry = report["directions"][direction]
            print(
                f"  {direction:>10} still {entry['facePx']:5d} dx {entry['faceDx']:+.3f}"
                f" | walk {entry['walkFacePx']:5d} dx {entry['walkFaceDx']:+.3f}"
            )
        for pair, value in report["mirrors"].items():
            print(f"  mirror {pair}: direct {value['direct']} vs mirror {value['mirror']}")
        if payload["violations"]:
            print("\n违规：")
            for problem in payload["violations"]:
                print("  -", problem)
        else:
            print("\nOK：8 方向朝向自洽")
    return 0 if not payload["violations"] else 1


if __name__ == "__main__":
    sys.exit(main())