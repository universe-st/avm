#!/usr/bin/env python3
"""生成「金手指版」专用 App 图标：在发布版图标左下角叠加原创金手指角标。

只写 `cordova/res/icon/android-goldenfinger/`，不改发布版的 `cordova/res/icon/android/`。
金手指版在 Android 构建时由 `tools/build-edition.mjs` 的 `ANDROID_EDITIONS.goldenfinger.iconDir`
指向这个目录（`cordova/config.xml` 基准模板仍是发布版图标，构建时临时渲染）。

角标：墨黑圆底 + 鎏金描边 + 金色上指食指（金手指），无文字、无第三方 emoji 字体依赖。
几何：
- 传统 mipmap（48dp×scale）：圆心在左下 (0.285, 0.715)，直径约 28%（在圆形/圆角遮罩内均不被裁）。
- 自适应前景（108dp×scale）：放在 72dp 可见视口左下 (0.34, 0.665)，直径约 18%（圆心到视口中心
  0.2298 + 可见半径 0.0872 = 0.317 < 0.3333，圆形遮罩仍留约 1.6% 边长余量）。
- 背景层与发布版相同（纯 #05060a），前景层保留 alpha，尺寸与颜色类型满足 `test/app-icon.test.ts`。

用法：`python3 tools/make-goldenfinger-icon.py`（先确保 `cordova/res/icon/android/` 已由
`tools/make-app-icon.py` 生成）。
"""
from __future__ import annotations

import shutil
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
SRC_ICONS = ROOT / "cordova" / "res" / "icon" / "android"
OUT_ICONS = ROOT / "cordova" / "res" / "icon" / "android-goldenfinger"
PREVIEW = ROOT / "docs" / "images" / "build-editions" / "goldenfinger-icon.png"

LEGACY = {"ldpi": 36, "mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}
ADAPTIVE = {"ldpi": 81, "mdpi": 108, "hdpi": 162, "xhdpi": 216, "xxhdpi": 324, "xxxhdpi": 432}

B = 1024  # 角标内部绘制分辨率（高分辨率降采样，保证小尺寸不糊）
CENTER = B // 2
RADIUS = 496
BG_DARK = (9, 11, 16)
GOLD_RING = (232, 190, 96)
GOLD_TOP = np.array([255, 236, 170], dtype=np.float32)
GOLD_BOTTOM = np.array([206, 138, 28], dtype=np.float32)
OUTLINE = np.array([58, 36, 10], dtype=np.float32)


def capsule_mask(box: tuple[int, int, int, int], radius: int) -> Image.Image:
    m = Image.new("L", (B, B), 0)
    ImageDraw.Draw(m).rounded_rectangle(box, radius=radius, fill=255)
    return m


def rotated_mask(box: tuple[int, int, int, int], radius: int, angle: float) -> Image.Image:
    m = Image.new("L", (B, B), 0)
    ImageDraw.Draw(m).rounded_rectangle(box, radius=radius, fill=255)
    return m.rotate(angle, resample=Image.Resampling.BICUBIC, center=(510, 650))


def gold_gradient(height: int = B) -> np.ndarray:
    """竖向香槟金→琥珀渐变 + 左侧柔光，返回 B×B×3 float。"""
    yy = np.linspace(0.0, 1.0, height, dtype=np.float32)[:, None]
    t = np.clip((yy - 0.20) / 0.66, 0.0, 1.0)
    col = GOLD_TOP * (1 - t) + GOLD_BOTTOM * t
    grad = np.repeat(col[:, None, :], B, axis=1)
    xx = np.linspace(0.0, 1.0, B, dtype=np.float32)[None, :]
    sheen = np.exp(-((xx - 0.42) / 0.20) ** 2) * 0.10
    yy_grid = np.linspace(0.0, 1.0, height, dtype=np.float32)[:, None]
    grad = grad * (1.0 + sheen[..., None] * (1.0 - yy_grid[..., None] * 0.5))
    return np.clip(grad, 0, 255)


def paste_masked(canvas: Image.Image, mask: Image.Image, rgb_or_grad, outline_px: int = 0) -> None:
    """把形状（可选深色描边）画到 RGBA canvas 上。mask 可重复使用。"""
    if outline_px > 0:
        dil = mask.filter(ImageFilter.MaxFilter(outline_px * 2 + 1))
        outline_mask = Image.fromarray(
            np.clip(np.asarray(dil, dtype=np.int16) - np.asarray(mask, dtype=np.int16), 0, 255).astype(np.uint8),
            "L",
        )
        layer = Image.new("RGBA", (B, B), (*[int(v) for v in OUTLINE], 255))
        canvas.paste(layer, (0, 0), outline_mask)
    if isinstance(rgb_or_grad, np.ndarray):
        fill = Image.fromarray(rgb_or_grad.astype(np.uint8), "RGB").convert("RGBA")
    else:
        fill = Image.new("RGBA", (B, B), (*rgb_or_grad, 255))
    canvas.paste(fill, (0, 0), mask)


def render_badge() -> Image.Image:
    """画 1024×1024 的金手指圆角标，返回 RGBA。"""
    canvas = Image.new("RGBA", (B, B), (0, 0, 0, 0))
    # 1) 墨黑圆底：竖向微渐变，外圈留 8px 透明边，内部圆半径 496。
    yy = np.linspace(0.0, 1.0, B, dtype=np.float32)[:, None, None]
    top = np.array([28, 30, 42], dtype=np.float32)
    bottom = np.array([7, 8, 12], dtype=np.float32)
    bg = np.repeat(top * (1 - yy) + bottom * yy, B, axis=1).astype(np.uint8)
    disc = Image.new("L", (B, B), 0)
    ImageDraw.Draw(disc).ellipse((CENTER - RADIUS, CENTER - RADIUS, CENTER + RADIUS, CENTER + RADIUS), fill=255)
    canvas.paste(Image.fromarray(bg, "RGB").convert("RGBA"), (0, 0), disc)

    # 2) 鎏金外环 + 内侧细亮线。
    d = ImageDraw.Draw(canvas)
    d.ellipse((CENTER - RADIUS, CENTER - RADIUS, CENTER + RADIUS, CENTER + RADIUS),
              outline=(*GOLD_RING, 255), width=34)
    d.ellipse((CENTER - RADIUS + 46, CENTER - RADIUS + 46, CENTER + RADIUS - 46, CENTER + RADIUS - 46),
              outline=(255, 222, 142, 140), width=10)
    # 高光弧（左上）让圆环像金属而非平涂。
    d.arc((CENTER - RADIUS + 16, CENTER - RADIUS + 16, CENTER + RADIUS - 16, CENTER + RADIUS - 16),
          start=196, end=268, fill=(255, 245, 200, 220), width=12)

    grad = gold_gradient()

    # 3) 手掌 + 三根蜷起的手指 + 伸直的食指（手形为原创圆角几何构图）。
    fingers = [
        capsule_mask((505, 190, 625, 665), 60),   # 食指（竖起来，最高）
        capsule_mask((420, 392, 532, 672), 54),   # 中指蜷起
        capsule_mask((342, 428, 448, 672), 50),   # 无名指蜷起
        capsule_mask((282, 476, 380, 672), 46),   # 小指蜷起
        capsule_mask((286, 560, 698, 800), 118),  # 手掌
        capsule_mask((348, 760, 650, 842), 40),   # 手腕底边
    ]
    hand = Image.new("L", (B, B), 0)
    for m in fingers:
        hand = Image.fromarray(np.maximum(np.asarray(hand), np.asarray(m)).astype(np.uint8), "L")

    # 手掌投影（压暗，不越出圆底）。
    shadow = hand.filter(ImageFilter.GaussianBlur(18))
    shadow_layer = Image.new("RGBA", (B, B), (0, 0, 0, 150))
    canvas.paste(shadow_layer, (10, 16), shadow)

    # 深棕粗描边 + 金色渐变填充。
    paste_masked(canvas, hand, grad, outline_px=15)

    # 4) 指缝雕刻线：压出三根蜷指的层次（不穿透描边）。
    lines = Image.new("RGBA", (B, B), (0, 0, 0, 0))
    ld = ImageDraw.Draw(lines)
    for x0, y0, y1 in [(526, 470, 662), (448, 492, 662), (372, 518, 662)]:
        ld.line((x0, y0, x0 - 10, y1), fill=(92, 52, 10, 230), width=11)
        for y in (y0, y1):
            ld.ellipse((x0 - 16, y - 11, x0 + 6, y + 11), fill=(92, 52, 10, 230))
    inner = Image.fromarray((np.asarray(hand) > 0).astype(np.uint8) * 255, "L")
    # 把线裁在手的实心内部（比描边内收一点）。
    inner = inner.filter(ImageFilter.MinFilter(9))
    canvas.alpha_composite(Image.composite(lines, Image.new("RGBA", (B, B), (0, 0, 0, 0)), inner))

    # 5) 拇指：斜压在掌心前，带自己的描边与略亮的金色，形成「握拳竖指」的经典金手指手势。
    thumb_mask = rotated_mask((360, 598, 686, 718), 58, 12)
    paste_masked(canvas, thumb_mask, np.clip(gold_gradient() * 1.06, 0, 255), outline_px=12)
    # 拇指高光弧。
    hl = Image.new("RGBA", (B, B), (0, 0, 0, 0))
    ImageDraw.Draw(hl).line((408, 628, 610, 672), fill=(255, 246, 202, 150), width=14)
    hl = hl.filter(ImageFilter.GaussianBlur(6)).rotate(12, resample=Image.Resampling.BICUBIC, center=(523, 658))
    canvas.alpha_composite(Image.composite(hl, Image.new("RGBA", (B, B), (0, 0, 0, 0)), thumb_mask))

    # 6) 食指/手掌左上柔光，增加金属体积感（裁在手形内）。
    glow = Image.new("RGBA", (B, B), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.rounded_rectangle((520, 232, 548, 520), radius=14, fill=(255, 248, 215, 165))
    gd.ellipse((330, 585, 450, 760), fill=(255, 246, 205, 105))
    glow = glow.filter(ImageFilter.GaussianBlur(10))
    hand_mask = Image.fromarray(np.maximum(np.asarray(hand), np.asarray(thumb_mask)).astype(np.uint8), "L")
    canvas.alpha_composite(Image.composite(glow, Image.new("RGBA", (B, B), (0, 0, 0, 0)), hand_mask))

    return canvas


def stamp(base: Image.Image, badge: Image.Image, center: tuple[float, float], side: float) -> Image.Image:
    """在 base 的左下位置 (center 为相对比例) 叠加边长 side×画布边长 的角标。"""
    w, h = base.size
    assert w == h
    out = base.convert("RGBA").copy()
    s = max(8, int(round(side * w)))
    b = badge.resize((s, s), Image.Resampling.LANCZOS)
    x = int(round(center[0] * w - s / 2))
    y = int(round(center[1] * h - s / 2))
    out.alpha_composite(b, (x, y))
    return out


def build_icons() -> list[dict]:
    if not SRC_ICONS.exists():
        raise SystemExit(f"[goldenfinger-icon] 缺少发布版图标目录：{SRC_ICONS}（先运行 tools/make-app-icon.py）")
    OUT_ICONS.mkdir(parents=True, exist_ok=True)
    badge = render_badge()
    rows = []
    for density, size in LEGACY.items():
        src = Image.open(SRC_ICONS / f"ic_launcher_{density}.png").convert("RGB")
        assert src.size == (size, size)
        out = stamp(src, badge, center=(0.285, 0.715), side=0.29).convert("RGB")
        p = OUT_ICONS / f"ic_launcher_{density}.png"
        out.save(p, optimize=True)
        rows.append((p.name, out.size))
    for density, size in ADAPTIVE.items():
        fg = Image.open(SRC_ICONS / f"ic_launcher_foreground_{density}.png").convert("RGBA")
        assert fg.size == (size, size)
        # 可见视口半径 = size/3；角标圆心 (0.34, 0.665)、边长 0.18*size：圆心距 0.2298*size + 可见半径 0.0872*size < 0.3333*size。
        assert ((0.34 - 0.5) ** 2 + (0.665 - 0.5) ** 2) ** 0.5 + 0.18 * (496 / B) / 2 < 1 / 3 - 0.005
        out = stamp(fg, badge, center=(0.34, 0.665), side=0.18)
        p = OUT_ICONS / f"ic_launcher_foreground_{density}.png"
        out.save(p, optimize=True)
        rows.append((p.name, out.size))
        bgp = OUT_ICONS / f"ic_launcher_background_{density}.png"
        shutil.copyfile(SRC_ICONS / f"ic_launcher_background_{density}.png", bgp)
    return [{"name": n, "size": f"{s[0]}x{s[1]}"} for n, s in rows]


def circle_mask(size: int) -> Image.Image:
    m = Image.new("L", (size, size), 0)
    ImageDraw.Draw(m).ellipse((0, 0, size - 1, size - 1), fill=255)
    return m


def rounded_mask(size: int, ratio: float = 0.22) -> Image.Image:
    big = Image.new("L", (size * 4, size * 4), 0)
    ImageDraw.Draw(big).rounded_rectangle((0, 0, size * 4 - 1, size * 4 - 1), radius=int(size * 4 * ratio), fill=255)
    return big.resize((size, size), Image.Resampling.LANCZOS)


def adaptive_composed(folder: Path, size: int, *, circle: bool) -> Image.Image:
    fg = Image.open(folder / "ic_launcher_foreground_xxxhdpi.png").convert("RGBA").resize((size, size), Image.Resampling.LANCZOS)
    bg = Image.open(folder / "ic_launcher_background_xxxhdpi.png").convert("RGB").resize((size, size), Image.Resampling.LANCZOS).convert("RGBA")
    tile = bg.copy()
    tile.alpha_composite(fg)
    mask = circle_mask(size) if circle else rounded_mask(size)
    return Image.composite(tile, Image.new("RGBA", (size, size), (15, 16, 22, 255)), mask).convert("RGB")


def build_preview() -> None:
    PREVIEW.parent.mkdir(parents=True, exist_ok=True)
    W, H = 1280, 900
    sheet = Image.new("RGB", (W, H), (15, 16, 22))
    d = ImageDraw.Draw(sheet)
    gold = (232, 190, 96)
    text = (236, 232, 222)
    muted = (150, 150, 160)

    def label(x, y, txt, color=text):
        d.text((x, y), txt, fill=color, font=_font(22))

    label(40, 26, "金手指版 App 图标 · 左下角金手指角标", gold)
    label(40, 62, "角标为原创几何绘制；发布版图标与资源不改动。", muted)

    # 第一排：四个 260px 大图 —— 传统（发布/金手指）+ 自适应圆形遮罩（发布/金手指）。
    panel = 260
    top_y = 112
    positions = [40, 342, 664, 966]
    rel = Image.open(SRC_ICONS / "ic_launcher_xxxhdpi.png").convert("RGB").resize((panel, panel), Image.Resampling.LANCZOS)
    gf = Image.open(OUT_ICONS / "ic_launcher_xxxhdpi.png").convert("RGB").resize((panel, panel), Image.Resampling.LANCZOS)
    rel_c = adaptive_composed(SRC_ICONS, panel, circle=True)
    gf_c = adaptive_composed(OUT_ICONS, panel, circle=True)
    for x, img, cap, col in [
        (positions[0], rel, "发布版 · 传统图标", muted),
        (positions[1], gf, "金手指版 · 传统图标", gold),
        (positions[2], rel_c, "发布版 · 自适应圆形遮罩", muted),
        (positions[3], gf_c, "金手指版 · 自适应圆形遮罩", gold),
    ]:
        sheet.paste(img, (x, top_y))
        label(x, top_y + panel + 10, cap, col)

    # 第二排左：小尺寸真实像素行（上发布 / 下金手指），按 192→36 从大到小排。
    label(40, 456, "小尺寸真实像素（192 → 36 px）", muted)
    x = 180
    for dens in ["xxxhdpi", "xxhdpi", "xhdpi", "hdpi", "mdpi", "ldpi"]:
        size = LEGACY[dens]
        r = Image.open(SRC_ICONS / f"ic_launcher_{dens}.png").convert("RGB")
        g = Image.open(OUT_ICONS / f"ic_launcher_{dens}.png").convert("RGB")
        sheet.paste(r, (x, 520))
        sheet.paste(g, (x, 660))
        x += size + 20
    label(40, 585, "发布版", muted)
    label(40, 725, "金手指版", gold)

    # 第二排右：自适应圆角方形遮罩。
    label(930, 456, "自适应圆角方形遮罩", muted)
    rel_r = adaptive_composed(SRC_ICONS, 160, circle=False)
    gf_r = adaptive_composed(OUT_ICONS, 160, circle=False)
    sheet.paste(rel_r, (930, 530))
    sheet.paste(gf_r, (1110, 530))
    label(950, 702, "发布版", muted)
    label(1118, 702, "金手指版", gold)
    sheet.save(PREVIEW, optimize=True)


def _font(size: int):
    from PIL import ImageFont
    for p in ["/System/Library/Fonts/Hiragino Sans GB.ttc", "/System/Library/Fonts/PingFang.ttc"]:
        try:
            return ImageFont.truetype(p, size)
        except Exception:
            continue
    return ImageFont.load_default()


def main() -> int:
    rows = build_icons()
    for r in rows:
        print(f"[goldenfinger-icon] {r['name']}  {r['size']}")
    build_preview()
    print(f"[goldenfinger-icon] preview → {PREVIEW.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
