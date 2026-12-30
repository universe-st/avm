#!/usr/bin/env python3
"""坤宁宫手谕线索特写：Seedream 废谕宣纸底图 → 640×800 PNG（四狮引泉朱笔图样）。

口径（2026-12-30 坤宁宫全面优化契约 §5）：
1. 底图由 Seedream 5.5 生成（摊开皱旧明黄宣纸，上半浓墨涂废、下半大片干净留白、右下角小朱砂印角、绝无爱心）；
2. 上半部墨迹区做羽化高斯模糊至完全读不出字形（无乱码汉字）；
3. 下半部干净纸面用朱红色 (188, 38, 34) 在 2× 超采样画布上绘制「四狮引泉图样」：
   - 中央细朱线长方形小池轮廓，池内两道平行细朱线象征中轴御桥；
   - 四周四个小朱圈：左上 NW、右上 NE、右下 SE、左下 SW（顺序与 KUNNING_LION_ORDER 一致）；
   - 每个小圈外侧画一道短朱线，方向严格从 src/map/core/kunning-puzzle.ts 正则读取 KUNNING_LION_TARGET：
     0 北（圈上方）/ 1 东（圈右方）/ 2 南（圈下方）/ 3 西（圈左方）；
   - 点 3 颗小朱砂圆点作旧点缀（圆点，绝不画成爱心）；
   - 图层带轻微高斯吃墨柔化与宣纸纹理吃墨感，最后 LANCZOS 缩回 640×800。
4. 输出对照板 .evidence/kunning-opt/edict-board.png 与 QA JSON .evidence/kunning-opt/edict-qa.json。

用法：
  python3 tools/kunning-assets/build_edict.py [--src path/to/raw.png]
"""
from __future__ import annotations

import argparse
import json
import re
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_SRC = ROOT / ".evidence/kunning-opt/edict-base-raw.png"
OUT = ROOT / "public/assets/img/kunning/edict_clue.png"
BOARD = ROOT / ".evidence/kunning-opt/edict-board.png"
QA = ROOT / ".evidence/kunning-opt/edict-qa.json"
PUZZLE_TS = ROOT / "src/map/core/kunning-puzzle.ts"

W, H = 640, 800
SS = 2  # 2× 超采样
VERMILION = (188, 38, 34)
DIRECTION_NAMES = {0: "north(上)", 1: "east(右)", 2: "south(下)", 3: "west(左)"}
# heading(d)：0 北 (0,-1)、1 东 (1,0)、2 南 (0,1)、3 西 (-1,0)
HEADING = {0: (0, -1), 1: (1, 0), 2: (0, 1), 3: (-1, 0)}

# 图样在 640×800 逻辑画布上的几何（落在下半部干净纸面区，避开右下角小印）
POOL_CX, POOL_CY = 300, 552
POOL_HALF_W, POOL_HALF_H = 68, 44
CIRCLE_R = 19
# 顺序严格对应 KUNNING_LION_ORDER：NW, NE, SE, SW
CIRCLE_CENTERS = [
    (POOL_CX - 124, POOL_CY - 86),  # NW (176, 466)
    (POOL_CX + 124, POOL_CY - 86),  # NE (424, 466)
    (POOL_CX + 124, POOL_CY + 86),  # SE (424, 638)
    (POOL_CX - 124, POOL_CY + 86),  # SW (176, 638)
]
DOT_CENTERS = [(138, 472, 3.0), (474, 560, 2.6), (338, 674, 3.2)]


def read_lion_targets() -> tuple[list[int], list[str]]:
    text = PUZZLE_TS.read_text(encoding="utf-8")
    m = re.search(r"KUNNING_LION_TARGET\b[^=]*=\s*\[([^\]]+)\]", text)
    if not m:
        raise SystemExit("未能在 kunning-puzzle.ts 找到 KUNNING_LION_TARGET")
    targets = [int(x) for x in re.findall(r"-?\d+", m.group(1))]
    mo = re.search(r"KUNNING_LION_ORDER\b[^=]*=\s*\[([^\]]+)\]", text)
    order = re.findall(r"['\"]([^'\"]+)['\"]", mo.group(1)) if mo else []
    if len(targets) != 4:
        raise SystemExit(f"KUNNING_LION_TARGET 应为 4 项，实读 {targets}")
    if order and order != ["northWest", "northEast", "southEast", "southWest"]:
        raise SystemExit(f"KUNNING_LION_ORDER 与预期四象限顺序不符：{order}")
    return targets, order


def blur_upper_ink(im: Image.Image) -> tuple[Image.Image, list[int], float]:
    """定位上半部深色墨迹区并做强高斯模糊 + 大半径羽化蒙版，彻底消除可辨识字形。"""
    arr = np.asarray(im).astype(np.float32)
    lum = 0.299 * arr[..., 0] + 0.587 * arr[..., 1] + 0.114 * arr[..., 2]
    # 在纸面横向范围内、上半部 y 8%..49% 寻找明显深色墨迹像素
    y0, y1 = int(im.height * 0.07), int(im.height * 0.49)
    x0, x1 = int(im.width * 0.10), int(im.width * 0.90)
    sub = lum[y0:y1, x0:x1]
    ys, xs = np.where(sub < 125)
    pad = int(im.width * 0.045)
    if len(xs) > 0:
        bx0 = max(int(im.width * 0.06), x0 + int(xs.min()) - pad)
        bx1 = min(int(im.width * 0.94), x0 + int(xs.max()) + pad)
        by0 = max(int(im.height * 0.05), y0 + int(ys.min()) - pad)
        by1 = min(int(im.height * 0.52), y0 + int(ys.max()) + pad)
    else:
        bx0, by0, bx1, by1 = x0, y0, x1, y1
    # 保证覆盖整个上半书写区基础带；下边界收在纸高 46%（=640×800 时 y≈368），
    # 羽化半径 40（≈16 逻辑 px），确保晕影不侵入 y>=405 的朱笔图样区（NW 顶线 y=416）。
    bx0 = min(bx0, int(im.width * 0.11))
    bx1 = max(bx1, int(im.width * 0.89))
    by0 = min(by0, int(im.height * 0.10))
    by1 = min(max(by1, int(im.height * 0.43)), int(im.height * 0.46))

    # 先用 MinFilter 让相邻墨道自然蔓延交融，再大半径高斯模糊晕成连续水墨涂改痕（避免分离圆点感）
    spread_size = int(round(im.width * 0.034)) | 1  # 1600 宽时 55（奇数）
    radius = round(im.width * 0.021, 1)  # 1600 宽时 33.6（缩到 640 后约 r=13.4）
    feather = round(im.width * 0.024, 1)
    smeared = im.filter(ImageFilter.MinFilter(spread_size)).filter(ImageFilter.GaussianBlur(radius=radius))
    blurred = Image.blend(im.filter(ImageFilter.GaussianBlur(radius=radius)), smeared, 0.55)
    mask = Image.new("L", im.size, 0)
    ImageDraw.Draw(mask).rectangle((bx0, by0, bx1, by1), fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(radius=feather))
    out = Image.composite(blurred, im, mask)
    return out, [bx0, by0, bx1, by1], radius


def draw_vermilion_diagram(base_rgb: Image.Image, targets: list[int]) -> tuple[Image.Image, list[dict]]:
    # 先归一到 640×800 再放大 2× 作为超采样画布
    work = base_rgb.convert("RGB").resize((W, H), Image.LANCZOS).resize((W * SS, H * SS), Image.LANCZOS)

    # 独立的朱笔墨层 L 蒙版（255 = 纯朱墨）
    ink = Image.new("L", (W * SS, H * SS), 0)
    d = ImageDraw.Draw(ink)

    def s(v: float) -> float:
        return v * SS

    # 1) 中央细朱线长方形小池轮廓
    px0, py0 = POOL_CX - POOL_HALF_W, POOL_CY - POOL_HALF_H
    px1, py1 = POOL_CX + POOL_HALF_W, POOL_CY + POOL_HALF_H
    d.rectangle((s(px0), s(py0), s(px1), s(py1)), outline=255, width=int(round(s(3.0))))

    # 2) 池内两道平行细朱线象征中轴桥（沿南北中轴竖直两道）
    for offset in (-10.0, 10.0):
        x = POOL_CX + offset
        d.line((s(x), s(py0 + 1), s(x), s(py1 - 1)), fill=255, width=int(round(s(2.2))))

    # 3) 四周四个小朱圈 + 外侧方向短线
    line_info: list[dict] = []
    quad_names = ["NW", "NE", "SE", "SW"]
    for i, ((cx, cy), target) in enumerate(zip(CIRCLE_CENTERS, targets)):
        d.ellipse(
            (s(cx - CIRCLE_R), s(cy - CIRCLE_R), s(cx + CIRCLE_R), s(cy + CIRCLE_R)),
            outline=255,
            width=int(round(s(3.4))),
        )
        hx, hy = HEADING[target]
        gap = CIRCLE_R + 8.0
        length = 23.0
        lx0, ly0 = cx + hx * gap, cy + hy * gap
        lx1, ly1 = cx + hx * (gap + length), cy + hy * (gap + length)
        # 短线用圆头：先画线再补两端圆点，保持粗细均匀
        w = int(round(s(4.2)))
        d.line((s(lx0), s(ly0), s(lx1), s(ly1)), fill=255, width=w)
        r_end = w / 2.0
        for ex, ey in ((lx0, ly0), (lx1, ly1)):
            d.ellipse((s(ex) - r_end, s(ey) - r_end, s(ex) + r_end, s(ey) + r_end), fill=255)
        line_info.append({
            "index": i,
            "quadrant": quad_names[i],
            "target": target,
            "directionName": DIRECTION_NAMES[target],
            "heading": [hx, hy],
            "circleCenter": [cx, cy],
            "lineStart": [lx0, ly0],
            "lineEnd": [lx1, ly1],
        })

    # 4) 三颗小朱砂圆点作旧点缀（严格圆形，非心形）
    for dx, dy, dr in DOT_CENTERS:
        d.ellipse((s(dx - dr), s(dy - dr), s(dx + dr), s(dy + dr)), fill=255)

    # 轻微宣纸吃墨：墨缘轻微化开（r≈0.9 在 2× 画布上）+ 纸纹吃墨深浅调制
    ink_soft = ink.filter(ImageFilter.GaussianBlur(radius=s(0.42)))
    work_arr = np.asarray(work).astype(np.float32)
    ink_arr = np.asarray(ink_soft).astype(np.float32) / 255.0
    # 从纸面亮度提取细腻纤维起伏作为吃墨深浅因子（0.80..1.0），让朱线像吃进宣纸而非矢量贴片
    lum = 0.299 * work_arr[..., 0] + 0.587 * work_arr[..., 1] + 0.114 * work_arr[..., 2]
    local_mean = np.asarray(
        Image.fromarray(np.clip(lum, 0, 255).astype(np.uint8), mode="L").filter(ImageFilter.GaussianBlur(radius=s(6)))
    ).astype(np.float32)
    grain = np.clip((lum - local_mean) / 255.0 + 0.9, 0.78, 1.0)
    alpha = np.clip(ink_arr * grain * 0.94, 0.0, 1.0)[..., None]
    verm = np.array(VERMILION, dtype=np.float32)[None, None, :]
    out_arr = work_arr * (1.0 - alpha) + verm * alpha
    out = Image.fromarray(np.clip(out_arr, 0, 255).astype(np.uint8), mode="RGB")
    return out.resize((W, H), Image.LANCZOS), line_info


def make_board(raw_small: Image.Image, blurred_small: Image.Image, final: Image.Image, line_info: list[dict]) -> None:
    font = None
    for fp in ("/System/Library/Fonts/PingFang.ttc", "/System/Library/Fonts/STHeiti Light.ttc", "/System/Library/Fonts/Supplemental/Arial.ttf"):
        try:
            font = ImageFont.truetype(fp, 20)
            small_font = ImageFont.truetype(fp, 16)
            break
        except Exception:
            continue
    if font is None:
        font = ImageFont.load_default()
        small_font = font

    pad = 20
    header_h = 56
    col_w = W
    board_w = col_w * 3 + pad * 4
    board_h = H + header_h + pad * 2 + 96
    board = Image.new("RGB", (board_w, board_h), (28, 28, 34))
    draw = ImageDraw.Draw(board)

    titles = [
        "① Seedream 原底图（未处理）",
        "② 上半墨迹羽化高斯模糊后（无乱码/零爱心）",
        "③ 最终 640×800（四狮引泉朱笔图样）",
    ]
    for i, (im, title) in enumerate(zip((raw_small, blurred_small, final), titles)):
        x = pad + i * (col_w + pad)
        draw.text((x, pad - 4), title, fill=(235, 225, 200), font=font)
        board.paste(im, (x, header_h))

    info_y = header_h + H + 16
    lines_text = [
        f"KUNNING_LION_TARGET 驱动方向：{line_info[0]['quadrant']}→{line_info[0]['directionName']}、"
        f"{line_info[1]['quadrant']}→{line_info[1]['directionName']}、"
        f"{line_info[2]['quadrant']}→{line_info[2]['directionName']}、"
        f"{line_info[3]['quadrant']}→{line_info[3]['directionName']}",
        "中央方池 + 池内两道中轴桥细朱线；NW 左上 / NE 右上 / SE 右下 / SW 左下四小朱圈，外侧短朱线指向各狮狮口朝向；3 颗小朱砂圆点。",
    ]
    for j, t in enumerate(lines_text):
        draw.text((pad, info_y + j * 32), t, fill=(210, 205, 195), font=small_font)

    BOARD.parent.mkdir(parents=True, exist_ok=True)
    board.save(BOARD, "PNG", optimize=True)


def main() -> None:
    parser = argparse.ArgumentParser(description="构建坤宁宫四狮引泉手谕线索图")
    parser.add_argument("--src", type=Path, default=DEFAULT_SRC, help="Seedream 手谕底图原始 PNG")
    parser.add_argument("--blur-radius", type=float, default=None, help="覆盖高斯模糊半径（作用于原图尺寸）")
    args = parser.parse_args()

    targets, order = read_lion_targets()
    raw = Image.open(args.src)
    if raw.mode != "RGB":
        rgba = raw.convert("RGBA")
        bg = Image.new("RGBA", rgba.size, (38, 28, 20, 255))
        bg.alpha_composite(rgba)
        raw_rgb = bg.convert("RGB")
    else:
        raw_rgb = raw
    im = raw_rgb.resize((1600, 2000), Image.LANCZOS)

    blurred, blur_box, radius = blur_upper_ink(im)
    if args.blur_radius is not None:
        mask = Image.new("L", im.size, 0)
        ImageDraw.Draw(mask).rectangle(tuple(blur_box), fill=255)
        mask = mask.filter(ImageFilter.GaussianBlur(radius=round(im.width * 0.028, 1)))
        blurred = Image.composite(im.filter(ImageFilter.GaussianBlur(radius=args.blur_radius)), im, mask)
        radius = args.blur_radius

    final, line_info = draw_vermilion_diagram(blurred, targets)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    final.save(OUT, "PNG", optimize=True)

    raw_small = im.resize((W, H), Image.LANCZOS)
    blurred_small = blurred.resize((W, H), Image.LANCZOS)
    make_board(raw_small, blurred_small, final, line_info)

    # 校验：四圈短线朝向相对圈心的位移方向必须与目标完全一致
    for info in line_info:
        cx, cy = info["circleCenter"]
        mx = (info["lineStart"][0] + info["lineEnd"][0]) / 2 - cx
        my = (info["lineStart"][1] + info["lineEnd"][1]) / 2 - cy
        hx, hy = info["heading"]
        assert (mx * hx + my * hy) > 0 and abs(mx * hy - my * hx) < 1e-6, f"方向不一致: {info}"

    # 干净纸面检查：四个圆圈内部（去掉朱圈边缘，r-7 内）应无残留黑墨团，最低亮度应保持纸面亮度
    farr = np.asarray(final).astype(np.float32)
    flum = 0.299 * farr[..., 0] + 0.587 * farr[..., 1] + 0.114 * farr[..., 2]
    circle_interior_min_lum = []
    for cx, cy in CIRCLE_CENTERS:
        yy, xx = np.ogrid[:H, :W]
        inside = (xx - cx) ** 2 + (yy - cy) ** 2 <= (CIRCLE_R - 7) ** 2
        circle_interior_min_lum.append(round(float(flum[inside].min()), 1))

    meta = {
        "source": str(Path(args.src).resolve()),
        "output": str(OUT.relative_to(ROOT)),
        "width": final.width,
        "height": final.height,
        "mode": final.mode,
        "bytes": OUT.stat().st_size,
        "vermilionRGB": list(VERMILION),
        "supersample": SS,
        "lionsOrder": order,
        "lionsTarget": targets,
        "blurBoxOn1600x2000": blur_box,
        "blurRadiusOn1600x2000": radius,
        "circleInteriorMinLuminance": circle_interior_min_lum,
        "lines": line_info,
        "board": str(BOARD.relative_to(ROOT)),
    }
    QA.write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(meta, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
