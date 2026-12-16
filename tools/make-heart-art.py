#!/usr/bin/env python3
"""养成系统「心图」UI 素材后处理（Pillow，本地免费，可复跑）。

用法：
    python3 tools/make-heart-art.py

输入（AI 原始输出，保持原样不改）：
    assets-src/ui/heart/raw/heart_sky.png            2048×2048 星盘背景
    assets-src/ui/heart/raw/heart_core.png           1024×1024 核心徽记
    assets-src/ui/heart/raw/virtue_<key>.png        1024×1024 品格徽记 ×7
    assets-src/ui/heart/raw/fragment_gem.png         1024×1024 碎片宝石
    assets-src/ui/heart/raw/icon_pofu.png            1024×1024 技能图标

输出：
    public/assets/img/core/heart_sky.webp          1232×1120 WebP q88（11:10 = 616:560 设计 px）
    public/assets/img/core/heart_core.png          256×256 RGBA
    public/assets/img/core/heart_virtue_<key>.png  256×256 RGBA ×7
    public/assets/img/core/fragment_gem.png        256×256 RGBA
    public/assets/img/core/icon_pofu.png           256×256 RGBA
    .evidence/growth/art/contact-sheet.png         深色底拼图（按显示尺寸排版）

图标处理（与 `tools/make-avm-icons.py` 同一套「不预乘 alpha」口径）：
    - 取 alpha 非零包围盒（阈值 8/255，滤掉近零噪声）→ 居中补成正方形，
      内容占 84%（四周各留 8% 边距）→ Lanczos 缩到 256×256；
    - 透明像素的 RGB 预填成亮色 #FFFAEE：Lanczos 不预乘 alpha，RGB 恒定才不会在边缘留暗边；
    - 不 4× 超采样：1024 源图缩到 256 已经是降采样，Lanczos 足够。

背景处理：
    - 先生成图透明边（原生 alpha 会把边缘淡出）合成到墨黑 #05060A 上，保证整图不透明；
    - 居中裁 11:10 → Lanczos 到 1232×1120；
    - 中心区域（中间 50% 方框）平均亮度若高于 CENTER_TARGET，整体按比例压暗，
      让前景金色节点能读出来；压暗后再算一次并打印实测值。
"""

from __future__ import annotations

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "assets-src" / "ui" / "heart" / "raw"
OUT_DIR = ROOT / "public" / "assets" / "img" / "core"
SHEET_DIR = ROOT / ".evidence" / "growth" / "art"

ALPHA_CROP_MIN = 8
BRIGHT = (255, 250, 238)  # 透明像素预填的亮色（暖白）
ICON_SIZE = 256
CONTENT_SHARE = 0.84  # 内容占方形边长的比例（= 四周各留 8%）

INK = (5, 6, 10)  # #05060A
SKY_ASPECT = (616, 560)
SKY_SIZE = (1232, 1120)
SKY_QUALITY = 88
CENTER_TARGET = 26.0  # 中心区平均亮度上限（0-255）

# (raw 文件名, 输出文件名)
ICONS: list[tuple[str, str]] = [
    ("heart_core.png", "heart_core.png"),
    ("virtue_kind.png", "heart_virtue_kind.png"),
    ("virtue_brave.png", "heart_virtue_brave.png"),
    ("virtue_loyal.png", "heart_virtue_loyal.png"),
    ("virtue_humble.png", "heart_virtue_humble.png"),
    ("virtue_reason.png", "heart_virtue_reason.png"),
    ("virtue_diligent.png", "heart_virtue_diligent.png"),
    ("virtue_temper.png", "heart_virtue_temper.png"),
    ("fragment_gem.png", "fragment_gem.png"),
    ("icon_pofu.png", "icon_pofu.png"),
]

VIRTUES = ["kind", "brave", "loyal", "humble", "reason", "diligent", "temper"]


def mean_luma(image: Image.Image, box: tuple[int, int, int, int] | None = None) -> float:
    region = image.crop(box) if box else image
    small = region.convert("L").resize((32, 32), Image.BOX)
    # Pillow 14 起 getdata  deprecated；有新版接口就用新版。
    reader = getattr(small, "get_flattened_data", None)
    pixels = list(reader() if reader else small.getdata())
    return sum(pixels) / len(pixels)


def prefill_transparent(image: Image.Image) -> Image.Image:
    """透明像素 RGB 预填亮色，alpha 原样保留（不预乘）。"""
    alpha = image.getchannel("A")
    opaque = alpha.point(lambda v: 255 if v > 0 else 0)
    rgb = Image.composite(image.convert("RGB"), Image.new("RGB", image.size, BRIGHT), opaque)
    out = rgb.convert("RGBA")
    out.putalpha(alpha)
    return out


def square_crop(image: Image.Image) -> Image.Image:
    """按 alpha 非零包围盒裁紧 → 居中补成正方形（内容占 CONTENT_SHARE）。"""
    alpha = image.getchannel("A")
    mask = alpha.point(lambda v: 255 if v >= ALPHA_CROP_MIN else 0)
    box = mask.getbbox()
    if box is None:
        raise SystemExit("alpha 全透明：源图没内容")
    cropped = image.crop(box)
    side = round(max(cropped.size) / CONTENT_SHARE)
    canvas = Image.new("RGBA", (side, side), (*BRIGHT, 0))
    canvas.alpha_composite(cropped, ((side - cropped.width) // 2, (side - cropped.height) // 2))
    return canvas


def build_icon(raw_path: Path, out_path: Path) -> dict[str, object]:
    source = Image.open(raw_path).convert("RGBA")
    squared = square_crop(prefill_transparent(source))
    icon = squared.resize((ICON_SIZE, ICON_SIZE), Image.LANCZOS)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    icon.save(out_path, "PNG", optimize=True)
    return {"file": out_path, "size": icon.size, "bytes": out_path.stat().st_size}


def build_sky() -> dict[str, object]:
    raw_path = RAW / "heart_sky.png"
    source = Image.open(raw_path).convert("RGBA")
    flat = Image.new("RGBA", source.size, (*INK, 255))
    flat.alpha_composite(source)
    flat = flat.convert("RGB")

    aspect_w, aspect_h = SKY_ASPECT
    if flat.width * aspect_h > flat.height * aspect_w:
        crop_w = round(flat.height * aspect_w / aspect_h)
        crop_h = flat.height
    else:
        crop_w = flat.width
        crop_h = round(flat.width * aspect_h / aspect_w)
    left = (flat.width - crop_w) // 2
    top = (flat.height - crop_h) // 2
    cropped = flat.crop((left, top, left + crop_w, top + crop_h))

    sky = cropped.resize(SKY_SIZE, Image.LANCZOS)

    # 中心区（中间 50% 方框）必须够暗：高于上限就整体压暗。
    cx, cy = SKY_SIZE[0] // 2, SKY_SIZE[1] // 2
    half = min(SKY_SIZE) // 4
    center_box = (cx - half, cy - half, cx + half, cy + half)
    before = mean_luma(sky, center_box)
    factor = 1.0
    if before > CENTER_TARGET:
        factor = CENTER_TARGET / before
        lookup = [min(255, round(i * factor)) for i in range(256)]
        sky = sky.point(lookup * 3) if sky.mode == "RGB" else sky
    after = mean_luma(sky, center_box)

    out_path = OUT_DIR / "heart_sky.webp"
    sky.save(out_path, "WEBP", quality=SKY_QUALITY, method=6)
    return {
        "file": out_path,
        "size": sky.size,
        "bytes": out_path.stat().st_size,
        "crop": (left, top, crop_w, crop_h),
        "center_before": before,
        "center_after": after,
        "factor": factor,
    }


def load_font(size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    for candidate in (
        "/System/Library/Fonts/PingFang.ttc",
        "/System/Library/Fonts/Hiragino Sans GB.ttc",
        "/usr/share/fonts/truetype/noto/NotoSansCJK-Regular.ttc",
    ):
        if Path(candidate).exists():
            try:
                return ImageFont.truetype(candidate, size)
            except OSError:
                continue
    return ImageFont.load_default()


def build_contact_sheet(outputs: dict[str, Path]) -> Path:
    """深色底拼图：按游戏里的显示尺寸排版，用来肉眼核对可读性。"""
    pad = 18
    label_h = 22
    virtue_cell = 48
    core_cell = 104
    gem_cell = 36
    pofu_cell = 44
    sky_w = 308
    sky_h = round(sky_w * SKY_ASPECT[1] / SKY_ASPECT[0])

    row1_w = len(VIRTUES) * (virtue_cell + pad) + pad
    row2_w = core_cell + gem_cell + pofu_cell + pad * 4
    title = "心图素材 · 深色底显示尺寸核对（品格 48 / 核心 104 / 宝石 36 / 技能 44）"
    title_font = load_font(18)
    title_w = round(title_font.getbbox(title)[2]) + pad * 2
    width = max(row1_w, row2_w, sky_w + pad * 2, title_w)
    header_h = 26
    row1_h = virtue_cell + label_h + pad * 2
    row2_h = core_cell + label_h + pad * 2
    row3_h = sky_h + label_h + pad * 2
    height = header_h + row1_h + row2_h + row3_h

    sheet = Image.new("RGB", (width, height), INK)
    draw = ImageDraw.Draw(sheet)
    font = load_font(15)
    draw.text((pad, 6), title, fill=(216, 183, 106), font=title_font)

    def place(name: str, size: int, x: int, y: int, caption: str) -> None:
        icon = Image.open(outputs[name]).convert("RGBA")
        icon = icon.resize((size, size), Image.LANCZOS) if icon.size != (size, size) else icon
        sheet.paste(icon, (x, y), icon)
        draw.text((x, y + size + 2), caption, fill=(150, 150, 160), font=font)

    # 第一行：七个品格徽记（游戏内 48 设计 px）
    y1 = header_h + pad
    for index, key in enumerate(VIRTUES):
        place(f"virtue_{key}", virtue_cell, pad + index * (virtue_cell + pad), y1, key)

    # 第二行：核心徽记 / 碎片宝石 / 技能图标
    y2 = header_h + row1_h + pad
    x2 = pad
    for name, cell, caption in (
        ("heart_core", core_cell, "heart_core 104"),
        ("fragment_gem", gem_cell, "gem 36"),
        ("icon_pofu", pofu_cell, "pofu 44"),
    ):
        place(name, cell, x2, y2, caption)
        x2 += cell + pad * 2

    # 第三行：星盘背景缩略（616×560 设计框的一半）
    y3 = header_h + row1_h + row2_h
    sky_thumb = Image.open(outputs["heart_sky"]).convert("RGB").resize((sky_w, sky_h), Image.LANCZOS)
    sheet.paste(sky_thumb, (pad, y3))
    draw.text((pad, y3 + sky_h + 2), "heart_sky（616×560 设计框缩略）", fill=(150, 150, 160), font=font)

    SHEET_DIR.mkdir(parents=True, exist_ok=True)
    out = SHEET_DIR / "contact-sheet.png"
    sheet.save(out, "PNG", optimize=True)
    return out


def main() -> None:
    missing = [raw for raw, _ in ICONS if not (RAW / raw).exists()]
    if not (RAW / "heart_sky.png").exists():
        missing.append("heart_sky.png")
    if missing:
        raise SystemExit("缺少源图：" + "、".join(missing))

    outputs: dict[str, Path] = {}
    print("[heart] 图标：")
    for raw, name in ICONS:
        info = build_icon(RAW / raw, OUT_DIR / name)
        key = name.rsplit(".", 1)[0]
        if key.startswith("heart_virtue_"):
            key = "virtue_" + key[len("heart_virtue_") :]
        outputs[key] = info["file"]
        print(f"  {name:28s} {info['size'][0]}×{info['size'][1]}  {info['bytes']:>7,d} B")

    print("[heart] 星盘背景：")
    sky = build_sky()
    outputs["heart_sky"] = sky["file"]
    print(
        f"  heart_sky.webp {sky['size'][0]}×{sky['size'][1]}  {sky['bytes']:>7,d} B  "
        f"crop={sky['crop']}  中心亮度 {sky['center_before']:.1f} → {sky['center_after']:.1f}（系数 {sky['factor']:.2f}）"
    )

    sheet = build_contact_sheet(outputs)
    print(f"[heart] 拼图：{sheet.relative_to(ROOT)}  {sheet.stat().st_size:,} B")
    total = sum(path.stat().st_size for path in outputs.values())
    print(f"[heart] 运行产物合计 {total:,} B（{len(outputs)} 个文件）")


if __name__ == "__main__":
    main()
