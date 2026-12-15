#!/usr/bin/env python3
"""绘制《刺客大战矿工》的线性图标集（程序绘制，不走 AI）。

用法：
    python3 tools/make-avm-icons.py

输出：
    public/assets/img/core/icon_<name>.png   96×96 RGBA、透明底、纯白 #F2EFE6
    .evidence/beautify/base/icons-sheet.png  深色底拼图（96px 原尺寸 + 32px 缩小对照）

规格（与 tools/make-ui-icons.py 同一套做法）：
    - 96×96 RGBA、4× 超采样（384 画布）后 Lanczos 缩回 96；
    - 纯白 #F2EFE6 线条 / 图形，透明底，运行时由 UI `setTint` 染色；
    - 四周留 8px（笔画外沿落在 8..88 之间）；
    - 常规线宽 6px，小尺寸强化图标 8px @96；端点与转角**全部是圆头**（圆帽 + 圆角连接）。

透明像素的 RGB 预填成线条色：Lanczos 缩放不预乘 alpha，RGB 恒定才不会在边缘留下暗边。
"""

from __future__ import annotations

from io import BytesIO
import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont, ImageFilter

SIZE = 96
SUPERSAMPLE = 4
STROKE = 6  # @96
COLOR = (242, 239, 230)  # #F2EFE6
TRANSPARENT = (*COLOR, 0)

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "public" / "assets" / "img" / "core"
SHEET = ROOT / ".evidence" / "beautify" / "base" / "icons-sheet.png"

K = SUPERSAMPLE
W = STROKE * K


def canvas() -> tuple[Image.Image, ImageDraw.ImageDraw]:
    image = Image.new("RGBA", (SIZE * K, SIZE * K), TRANSPARENT)
    return image, ImageDraw.Draw(image)


def _p(point: tuple[float, float]) -> tuple[float, float]:
    return (point[0] * K, point[1] * K)


def _pts(points: list[tuple[float, float]]) -> list[tuple[float, float]]:
    return [_p(point) for point in points]


def dot(draw: ImageDraw.ImageDraw, center: tuple[float, float], r: float) -> None:
    """实心圆（r 为 @96 半径）。"""
    cx, cy = _p(center)
    rr = r * K
    draw.ellipse([cx - rr, cy - rr, cx + rr, cy + rr], fill=(*COLOR, 255))


def stroke(
    draw: ImageDraw.ImageDraw,
    points: list[tuple[float, float]],
    closed: bool = False,
) -> None:
    """折线：圆帽 + 圆角连接（每个顶点补一个半径 = 线宽/2 的圆）。"""
    pts = _pts(points)
    if closed:
        pts = [*pts, pts[0]]
    draw.line(pts, fill=(*COLOR, 255), width=W, joint="curve")
    for x, y in pts:
        draw.ellipse([x - W / 2, y - W / 2, x + W / 2, y + W / 2], fill=(*COLOR, 255))


def ring(draw: ImageDraw.ImageDraw, center: tuple[float, float], r: float) -> None:
    """圆环：r 是**笔画中心线**半径（笔画占 r±3）。"""
    cx, cy = _p(center)
    outer = (r + STROKE / 2) * K
    draw.ellipse([cx - outer, cy - outer, cx + outer, cy + outer], outline=(*COLOR, 255), width=W)


def arc(
    draw: ImageDraw.ImageDraw,
    center: tuple[float, float],
    r: float,
    start: float,
    end: float,
) -> None:
    """圆弧：角度按 PIL 约定（0° = 3 点钟方向，顺时针为正，y 轴向下）；两端圆帽。"""
    cx, cy = _p(center)
    outer = (r + STROKE / 2) * K
    draw.arc([cx - outer, cy - outer, cx + outer, cy + outer], start, end, fill=(*COLOR, 255), width=W)
    for angle in (start, end):
        a = math.radians(angle)
        dot(draw, (center[0] + r * math.cos(a), center[1] + r * math.sin(a)), STROKE / 2)


def ellipse_points(
    center: tuple[float, float],
    rx: float,
    ry: float,
    angle: float,
    n: int = 72,
) -> list[tuple[float, float]]:
    """旋转椭圆的轮廓点（角度顺时针为正）。"""
    a = math.radians(angle)
    ca, sa = math.cos(a), math.sin(a)
    out: list[tuple[float, float]] = []
    for i in range(n):
        t = 2 * math.pi * i / n
        x, y = rx * math.cos(t), ry * math.sin(t)
        out.append((center[0] + x * ca - y * sa, center[1] + x * sa + y * ca))
    return out


def polar(center: tuple[float, float], r: float, angle: float) -> tuple[float, float]:
    """极坐标点（角度按 PIL 约定：0° = 3 点钟方向，顺时针为正）。"""
    a = math.radians(angle)
    return (center[0] + r * math.cos(a), center[1] + r * math.sin(a))


def gear_points(
    center: tuple[float, float],
    teeth: int = 8,
    r_root: float = 24.0,
    r_tip: float = 33.0,
    half_tip: float = 8.0,
    half_root: float = 11.5,
) -> list[tuple[float, float]]:
    """齿轮外轮廓（梯形齿 + 齿间根圆弧），配合 `stroke(closed=True)` 画成一条连续描边。"""
    step = 360 / teeth
    pts: list[tuple[float, float]] = []
    for i in range(teeth):
        base = -90 + i * step
        pts.append(polar(center, r_root, base - half_root))
        for t in (-half_tip, -half_tip / 3, half_tip / 3, half_tip):
            pts.append(polar(center, r_tip, base + t))
        pts.append(polar(center, r_root, base + half_root))
        span = step - 2 * half_root
        for k in (1, 2, 3):
            pts.append(polar(center, r_root, base + half_root + span * k / 4))
    return pts


def fill(draw: ImageDraw.ImageDraw, points: list[tuple[float, float]]) -> None:
    """实心多边形（脚印这类本来就该是实心的图形）。"""
    draw.polygon(_pts(points), fill=(*COLOR, 255))


# ---------------------------------------------------------------- 菜单

def icon_save(draw: ImageDraw.ImageDraw) -> None:
    """存档：软盘。"""
    stroke(draw, [(16, 16), (80, 16), (80, 80), (16, 80)], closed=True)
    stroke(draw, [(32, 16), (32, 38), (60, 38), (60, 16)])
    stroke(draw, [(30, 80), (30, 56), (66, 56), (66, 80)])


def icon_load(draw: ImageDraw.ImageDraw) -> None:
    """读档：打开的文件夹 + 向上的箭头。"""
    stroke(draw, [(14, 78), (14, 26), (36, 26), (44, 36), (82, 36), (82, 78)], closed=True)
    stroke(draw, [(48, 66), (48, 48)])
    stroke(draw, [(40, 56), (48, 48), (56, 56)])


def icon_settings(draw: ImageDraw.ImageDraw) -> None:
    """设置：齿轮（一条连续的梯形齿描边 + 中心孔）。"""
    stroke(draw, gear_points((48, 48)), closed=True)
    ring(draw, (48, 48), 8)


def icon_volume(draw: ImageDraw.ImageDraw) -> None:
    """音量：喇叭 + 两道声波。"""
    stroke(draw, [(21, 40), (31, 40), (47, 28), (47, 68), (31, 56), (21, 56)], closed=True)
    arc(draw, (49, 48), 14, -42, 42)
    arc(draw, (49, 48), 26, -42, 42)


def icon_credits(draw: ImageDraw.ImageDraw) -> None:
    """制作人员：卷轴（右上卷起、右下卷起、左下卷起的纸卷 + 两行字）。

    坐标由 24 网格的经典卷轴图标按 3.8 倍放大得到（X = 3.8x − 5.2，Y = 3.8y + 0.5）。
    """
    stroke(draw, [(25.2, 11.9), (59.4, 11.9)])  # 上沿
    arc(draw, (59.4, 19.5), 7.6, 270, 360)  # 右上卷
    stroke(draw, [(67.0, 19.5), (67.0, 65.1)])  # 右沿
    stroke(draw, [(25.2, 80.3), (70.8, 80.3)])  # 下沿
    arc(draw, (70.8, 72.7), 7.6, 0, 90)  # 右下卷
    stroke(draw, [(78.4, 72.7), (78.4, 68.9)])
    arc(draw, (74.6, 68.9), 3.8, 270, 360)
    stroke(draw, [(74.6, 65.1), (36.6, 65.1)])
    arc(draw, (36.6, 68.9), 3.8, 180, 270)
    stroke(draw, [(32.8, 68.9), (32.8, 72.7)])
    arc(draw, (25.2, 72.7), 7.6, 0, 180)  # 左下卷
    stroke(draw, [(17.6, 72.7), (17.6, 19.5)])  # 左沿
    arc(draw, (25.2, 19.5), 7.6, 180, 270)
    stroke(draw, [(25.2, 11.9), (36.6, 11.9)])
    stroke(draw, [(32.8, 30.9), (51.8, 30.9)])  # 两行字
    stroke(draw, [(32.8, 46.1), (51.8, 46.1)])


def icon_back(draw: ImageDraw.ImageDraw) -> None:
    """返回：向左的箭头。"""
    stroke(draw, [(78, 48), (18, 48)])
    stroke(draw, [(36, 30), (18, 48), (36, 66)])


# ---------------------------------------------------------------- 探索

def icon_interact(draw: ImageDraw.ImageDraw) -> None:
    """交互：伸直食指的手。"""
    stroke(draw, [(36, 50), (36, 26)])
    arc(draw, (43, 26), 7, 180, 360)
    stroke(draw, [(50, 26), (50, 46), (64, 46)])
    arc(draw, (64, 52), 6, 270, 360)
    stroke(draw, [(70, 52), (70, 64)])
    arc(draw, (64, 64), 6, 0, 90)
    stroke(draw, [(64, 70), (54, 82), (44, 82), (26, 58), (36, 50)])


def icon_backstab(draw: ImageDraw.ImageDraw) -> None:
    """背刺：斜向下的匕首。"""
    stroke(draw, [(47, 32), (14, 82), (64, 49)], closed=True)
    stroke(draw, [(39, 24), (72, 57)])
    stroke(draw, [(56, 40), (78, 18)])
    dot(draw, (78, 18), 5)


def icon_thrust(draw: ImageDraw.ImageDraw) -> None:
    """解离突刺：水平穿出的长菱形和断开的速度线。"""
    stroke(draw, [(33, 48), (50, 29), (83, 48), (50, 67)], closed=True)
    for y in (24, 72):
        stroke(draw, [(14, y), (31, y)])
    stroke(draw, [(13, 48), (58, 48)])


def icon_life(draw: ImageDraw.ImageDraw) -> None:
    arc(draw, (31, 34), 18, 147, 342)
    arc(draw, (65, 34), 18, 198, 393)
    stroke(draw, [(16, 44), (48, 80), (80, 44)])


def icon_speed(draw: ImageDraw.ImageDraw) -> None:
    stroke(draw, [(55, 13), (19, 54), (44, 54), (38, 83), (77, 39), (51, 39)], closed=True)


def icon_dodge(draw: ImageDraw.ImageDraw) -> None:
    for x in (14, 45):
        stroke(draw, [(x, 19), (x+28, 48), (x, 77)])


def icon_crit(draw: ImageDraw.ImageDraw) -> None:
    stroke(draw, [polar((48, 48), 35 if i % 2 == 0 else 16, i*30) for i in range(12)], closed=True)
    dot(draw, (48, 48), 5)


def icon_will(draw: ImageDraw.ImageDraw) -> None:
    stroke(draw, [(48, 13), (79, 48), (48, 83), (17, 48)], closed=True)
    draw.polygon(_pts([(48, 32), (60, 48), (48, 64), (36, 48)]), fill=(*COLOR, 255))


def icon_buff(draw: ImageDraw.ImageDraw) -> None:
    stroke(draw, [(15, 44), (48, 14), (81, 44)])
    stroke(draw, [(15, 77), (48, 47), (81, 77)])


def icon_sneak(draw: ImageDraw.ImageDraw) -> None:
    """潜行：一前一后两枚脚印（实心：脚掌 + 脚跟，留一道足弓的空隙）。"""
    for center, angle in (((34, 60), -10), ((62, 34), 10)):
        a = math.radians(angle)
        sole = (center[0] + 8 * math.sin(a), center[1] - 8 * math.cos(a))
        heel = (center[0] - 15 * math.sin(a), center[1] + 15 * math.cos(a))
        fill(draw, ellipse_points(sole, 9, 13, angle))
        dot(draw, heel, 5.5)


def icon_map(draw: ImageDraw.ImageDraw) -> None:
    """地图：三折地图。"""
    stroke(draw, [(14, 24), (34, 16), (62, 24), (82, 16), (82, 72), (62, 80), (34, 72), (14, 80)], closed=True)
    stroke(draw, [(34, 16), (34, 72)])
    stroke(draw, [(62, 24), (62, 80)])


# ---------------------------------------------------------------- 战斗

def icon_attack(draw: ImageDraw.ImageDraw) -> None:
    """攻击：交叉双剑。"""
    for sign in (-1, 1):
        def point(x, y):
            return (48 + sign * x, y)
        draw.polygon(_pts([point(34, 14), point(29, 31), point(-10, 70),
                           point(-22, 58), point(17, 19)]), fill=(*COLOR, 255))
        stroke(draw, [point(-30, 50), point(-2, 78)])
        stroke(draw, [point(-16, 64), point(-33, 81)])


def icon_move(draw: ImageDraw.ImageDraw) -> None:
    """移动：四向箭头。"""
    stroke(draw, [(16, 48), (80, 48)])
    stroke(draw, [(28, 36), (16, 48), (28, 60)])
    stroke(draw, [(68, 36), (80, 48), (68, 60)])
    stroke(draw, [(48, 16), (48, 80)])
    stroke(draw, [(36, 28), (48, 16), (60, 28)])
    stroke(draw, [(36, 68), (48, 80), (60, 68)])


def icon_guard(draw: ImageDraw.ImageDraw) -> None:
    """防御：盾。"""
    stroke(draw, [(18, 22), (48, 14), (78, 22), (78, 46), (48, 82), (18, 46)], closed=True)
    stroke(draw, [(48, 30), (48, 62)])


def icon_item(draw: ImageDraw.ImageDraw) -> None:
    """物品：药水瓶。"""
    stroke(draw, [(34, 14), (62, 14)])
    stroke(draw, [(41, 14), (41, 36)])
    stroke(draw, [(55, 14), (55, 36)])
    ring(draw, (48, 58), 24)
    stroke(draw, [(28, 60), (68, 60)])


def icon_wait(draw: ImageDraw.ImageDraw) -> None:
    """待机：沙漏。"""
    stroke(draw, [(22, 16), (74, 16)])
    stroke(draw, [(22, 80), (74, 80)])
    stroke(draw, [(28, 16), (48, 48), (68, 16)])
    stroke(draw, [(28, 80), (48, 48), (68, 80)])


COMPACT = (icon_attack, icon_backstab, icon_thrust, icon_life, icon_speed, icon_dodge, icon_crit, icon_will, icon_buff)

ICONS: tuple[tuple[str, str, object], ...] = (
    ("save", "菜单", icon_save),
    ("load", "菜单", icon_load),
    ("settings", "菜单", icon_settings),
    ("volume", "菜单", icon_volume),
    ("credits", "菜单", icon_credits),
    ("back", "菜单", icon_back),
    ("interact", "探索", icon_interact),
    ("backstab", "探索", icon_backstab),
    ("sneak", "探索", icon_sneak),
    ("map", "探索", icon_map),
    ("attack", "战斗", icon_attack),
    ("move", "战斗", icon_move),
    ("guard", "战斗", icon_guard),
    ("item", "战斗", icon_item),
    ("wait", "战斗", icon_wait),
    ("thrust", "解离突刺", icon_thrust),
    ("life", "生命", icon_life),
    ("speed", "速度", icon_speed),
    ("dodge", "闪避", icon_dodge),
    ("crit", "暴击", icon_crit),
    ("will", "意志", icon_will),
    ("buff", "持续增益", icon_buff),
)


def render(painter) -> Image.Image:
    image, draw = canvas()
    painter(draw)
    if painter in COMPACT:
        image.putalpha(image.getchannel("A").filter(ImageFilter.MaxFilter(2*K+1)))
    return image.resize((SIZE, SIZE), Image.Resampling.LANCZOS)


def content_bounds(image: Image.Image) -> tuple[int, int, int, int]:
    """不透明像素的包围盒（用来核对「四周留 8px」）。"""
    alpha = image.getchannel("A")
    bbox = alpha.point(lambda v: 255 if v > 8 else 0).getbbox()
    return bbox if bbox is not None else (0, 0, 0, 0)


def label_font(size: int) -> ImageFont.ImageFont:
    for candidate in (
        "/System/Library/Fonts/Supplemental/Arial.ttf",
        "/System/Library/Fonts/Menlo.ttc",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    ):
        if Path(candidate).exists():
            try:
                return ImageFont.truetype(candidate, size)
            except OSError:
                continue
    return ImageFont.load_default()


def make_sheet(images: dict[str, Image.Image]) -> None:
    """深色底拼图：每格 = 96px 原尺寸 + 32px 缩小对照（看缩小后还认不认得出）。"""
    cols, cell_w, cell_h, pad = 5, 168, 156, 16
    rows = math.ceil(len(ICONS) / cols)
    sheet = Image.new("RGBA", (cols * cell_w + pad, rows * cell_h + pad), (5, 6, 10, 255))
    draw = ImageDraw.Draw(sheet)
    font = label_font(15)
    small_font = label_font(11)
    for index, (name, group, _) in enumerate(ICONS):
        x = pad + (index % cols) * cell_w
        y = pad + (index // cols) * cell_h
        draw.rectangle([x, y, x + cell_w - 12, y + cell_h - 12], outline=(42, 42, 51, 255), width=1)
        icon = images[name]
        sheet.alpha_composite(icon, (x + 10, y + 10))
        small = icon.resize((32, 32), Image.Resampling.LANCZOS)
        sheet.alpha_composite(small, (x + cell_w - 12 - 32 - 10, y + 10 + 96 - 32))
        draw.text((x + 10, y + 110), name, fill=(242, 239, 230, 255), font=font)
        draw.text((x + 10, y + 129), f"img.ui.icon.{name} · {group}", fill=(155, 148, 134, 255), font=small_font)
    SHEET.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(SHEET, optimize=True)


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    images: dict[str, Image.Image] = {}
    for name, _, painter in ICONS:
        image = render(painter)
        images[name] = image
        path = OUT_DIR / f"icon_{name}.png"
        encoded = BytesIO()
        image.save(encoded, format="PNG", optimize=True)
        if not path.exists() or path.read_bytes() != encoded.getvalue():
            path.write_bytes(encoded.getvalue())
        left, top, right, bottom = content_bounds(image)
        margin = min(left, top, SIZE - right, SIZE - bottom)
        flag = "" if margin >= 8 else f"  ← 留白不足 8px（{margin}px）"
        print(f"[icons] {path.name} {path.stat().st_size} bytes  bbox=({left},{top},{right},{bottom}){flag}")
    make_sheet(images)
    print(f"[icons] 拼图 {SHEET.relative_to(ROOT)} {SHEET.stat().st_size} bytes")


if __name__ == "__main__":
    main()
