"""修复御膳房行走素材的两类历史问题（2026-12-06 邮件 245）。

1. `old_mai_walk_*`：白色脸谱在抠图时整块被抠掉了 —— alpha 通道里脸是一整片透明，
   RGB 却还在（灰白的脸谱色）。这里把它补回来：
   - 泛洪从画面边框出发，**只穿过全透明像素**（alpha==0），走不到的就是「角色内部的洞」；
   - 洞再腐蚀 1px（去掉轮廓上的抗锯齿细边），剩下的是脸；
   - 脸内 alpha 补成 255；灰白底色统一成脸谱白 (250,248,250)，眼睛/红鼻/嘴（有彩度）
     保留原色 —— 只补 alpha、不改五官，才不会把脸抹平成一团白。
2. `eunuch_walk_*`：行走帧是用另一段视频抽的，人和静态图比瘦一圈（torso 窄 25–35%）。
   以「头的宽度」为锚（头在行走里不变形），把整张 sheet **统一**按一个横向比例放回静态图
   的比例 —— 逐帧缩放会让人忽胖忽瘦，绝不能那么做。

用法：
  python3 tools/repair-kitchen-walk-assets.py --check     # 只报告
  python3 tools/repair-kitchen-walk-assets.py --apply     # 就地改 webp
"""

from __future__ import annotations

import argparse
import sys
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
CAST = ROOT / "public/assets/img/character/ch01/kitchen"
DIRS = ("down", "up", "left", "right", "down_left", "down_right", "up_left", "up_right")
FRAME_W = 192
FRAME_H = 400
FRAMES = 20


def frame_boxes():
    for index in range(FRAMES):
        yield index, (index * FRAME_W, 0, (index + 1) * FRAME_W, FRAME_H)


def enclosed_transparent(alpha: np.ndarray) -> np.ndarray:
    """从边框泛洪、只穿过 alpha==0 的像素；返回「走不到的透明像素」。"""
    height, width = alpha.shape
    seen = np.zeros((height, width), dtype=bool)
    queue: deque[tuple[int, int]] = deque()
    for x in range(width):
        queue.append((x, 0))
        queue.append((x, height - 1))
    for y in range(height):
        queue.append((0, y))
        queue.append((width - 1, y))
    while queue:
        x, y = queue.popleft()
        if x < 0 or y < 0 or x >= width or y >= height:
            continue
        if seen[y, x]:
            continue
        seen[y, x] = True
        if alpha[y, x] > 0:
            continue
        queue.extend(((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)))
    return (~seen) & (alpha < 250)


def restore_face(sheet: Image.Image) -> tuple[Image.Image, int]:
    out = sheet.copy()
    fixed = 0
    for _, box in frame_boxes():
        frame = np.array(sheet.crop(box).convert("RGBA")).astype(np.int16)
        alpha = frame[..., 3]
        holes = enclosed_transparent(alpha)
        if not holes.any():
            continue
        mask = Image.fromarray((holes * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3))
        holes = np.array(mask) > 0
        red, green, blue = frame[..., 0], frame[..., 1], frame[..., 2]
        chroma = np.maximum(np.maximum(red, green), blue) - np.minimum(np.minimum(red, green), blue)
        frame[holes, 3] = 255
        grayish = holes & (chroma < 30)
        frame[grayish] = (250, 248, 250, 255)
        fixed += int(holes.sum())
        out.paste(Image.fromarray(frame.astype(np.uint8), "RGBA"), (box[0], 0))
    return out, fixed


def head_width(image: Image.Image) -> int | None:
    """最上面 30% 里最宽的一行（头 + 帽子），静态/行走共用这个锚。"""
    alpha = image.getchannel("A")
    width, height = image.size
    best = 0
    for y in range(0, int(height * 0.3)):
        xs = [x for x in range(width) if alpha.getpixel((x, y)) > 40]
        if xs:
            best = max(best, max(xs) - min(xs) + 1)
    return best or None


def median(values: list[int]) -> int:
    return sorted(values)[len(values) // 2]


def widen_walk_sheet(still: Image.Image, sheet: Image.Image) -> tuple[Image.Image, float]:
    still_head = head_width(still)
    heads = []
    for _, box in frame_boxes():
        frame = sheet.crop(box)
        if frame.getchannel("A").getbbox() is None:
            continue
        head = head_width(frame)
        if head:
            heads.append(head)
    if not still_head or not heads:
        return sheet, 1.0
    factor = still_head / median(heads)
    factor = max(1.0, min(1.45, factor))  # 只修「变瘦」，不缩小、也别一次放大过头
    if factor < 1.02:
        return sheet, 1.0
    out = Image.new("RGBA", sheet.size, (0, 0, 0, 0))
    for _, box in frame_boxes():
        frame = sheet.crop(box)
        if frame.getchannel("A").getbbox() is None:
            out.paste(frame, (box[0], 0))
            continue
        new_width = round(frame.width * factor)
        scaled = frame.resize((new_width, frame.height), Image.LANCZOS)
        canvas = Image.new("RGBA", (FRAME_W, FRAME_H), (0, 0, 0, 0))
        # 头顶/脚底不动，只按帧中心横向展开
        canvas.alpha_composite(scaled, ((FRAME_W - new_width) // 2, 0))
        out.paste(canvas, (box[0], 0))
    return out, factor


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--apply", action="store_true")
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()

    if not CAST.exists():
        print(f"[fail] 找不到素材目录 {CAST}", file=sys.stderr)
        return 1

    report: list[str] = []
    for slug in ("old_mai", "eunuch"):
        for direction in DIRS:
            still_path = CAST / slug / f"{slug}_{direction}.png"
            walk_path = CAST / slug / f"{slug}_walk_{direction}.webp"
            if not walk_path.exists() or not still_path.exists():
                report.append(f"[skip] {slug}_{direction}: 缺文件")
                continue
            still = Image.open(still_path).convert("RGBA")
            sheet = Image.open(walk_path).convert("RGBA")
            original = sheet.copy()

            if slug == "old_mai":
                sheet, fixed = restore_face(sheet)
                note = f"补回脸谱 {fixed} px"
            else:
                sheet, factor = widen_walk_sheet(still, sheet)
                note = f"横向 ×{factor:.3f}"

            changed = sheet.tobytes() != original.tobytes()
            report.append(f"[{'ok' if changed else '--'}] {slug}_{direction}: {note}")
            if args.apply and changed:
                sheet.save(walk_path, format="WEBP", quality=92, method=6)

    print("\n".join(report))
    if not args.apply:
        print("\n（--check 未写盘；加 --apply 才改素材）")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())