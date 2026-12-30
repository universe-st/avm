#!/usr/bin/env python3
"""坤宁宫「庭院宫阙」底图合成 + 立物探针与运行时元数据导出（纯 Pillow/numpy，确定性、固定种子）。

读 `src/map/rooms/ch01-kunning.ts`（唯一真值）：
  - `KUNNING_ROOM_ASCII`（64×88 全开基准碰撞字符）
  - `KUNNING_TERRAIN`（64×88 地表码：x s o g w b d t m，花圃 g 一律带白石牙石边，不用 f）
  - `KUNNING_PROPS`（15 种立物：name + 根底锚定格 [c,r] + 设计 px w/h + flip）
  - `KUNNING_POINTS`（4 尊石狮座坐标、点位）
  - `KUNNING_ZONES` / `KUNNING_GATES`

美术纪律（契约 2026-12-30 §0/§2）：
  * **绝不使用 Pillow 画立物**。立物只从契约 §2 指定的源 webp/png 读取：
    - 按 `KUNNING_PROPS.w/h`（设计显示像素）换算源格画布尺寸 `(w/2, h/2)` 重采样 alpha 计算探针；
    - 只把立物叠进 `.evidence` preview 供肉眼审阅，地形 20 块 webp 里**不烘立物**（运行时由 KunningGarden 以纹理立物绘制）。
  * 屋顶只有正殿使用金琉璃重檐大屋顶；1–2 格内院隔墙/外墙一律朱红宫墙身 + 深黛青琉璃墙帽 + 汉白玉下碱，
    彻底消灭「金瓦黄条迷宫/竹签」。
  * 成排后宫/配殿为分块深黛筒瓦屋面（正脊/吻兽端饰/垂脊/筒瓦瓦垄/瓦当滴水）+ 天沟火巷 + 天井院落，不做死蓝平板。

输出
----
  public/assets/img/map/ch01/kunning/terrain-0..19.webp          4 列 × 5 行；每块 768×864 源 px（16×18 格，48px/格）
  src/world/kunning-map.gen.ts                                   运行时元数据（块/overhead/立物探针/水面/分区）
  .evidence/kunning-map/kunning-full.png + kunning-zoom-*.png     预览（≤3000px 长边，叠真实立物源图）
  .evidence/kunning-opt/map-full-after.png                        给 Lead 审阅的全图预览
  .evidence/kunning-map/map-manifest.json                         块尺寸/字节/立物探针/覆盖统计

防空气墙硬断言（脚本内直接失败退出）：
  * 每个立物的 alpha 探针格必须落在 `#` 或 `o` 格上，绝不落在可走格或门格；
  * 所有 `o` 格必须由 水体(terrain w) / 立物探针 / 4 尊石狮座 覆盖；
  * 所有 `#` 格都被屋面或墙体绘制函数覆盖；所有立物源图存在且非空 alpha。
"""
from __future__ import annotations

import json
import math
import os
import re
import sys
from collections import deque
from pathlib import Path
from typing import Sequence

from PIL import Image, ImageDraw, ImageFilter

sys.path.insert(0, str(Path(__file__).resolve().parent))
import cining_art as A  # noqa: E402
from cining_art import P, rgba, rng_for  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
ROOM_TS = ROOT / "src" / "map" / "rooms" / "ch01-kunning.ts"
PUBLIC_DIR = ROOT / "public"
OUT_DIR = PUBLIC_DIR / "assets" / "img" / "map" / "ch01" / "kunning"
STANDEE_DIR = OUT_DIR / "standees"
EVIDENCE = ROOT / ".evidence" / "kunning-map"
OPT_EVIDENCE = ROOT / ".evidence" / "kunning-opt"
GEN_TS = ROOT / "src" / "world" / "kunning-map.gen.ts"

COLS, ROWS = 64, 88
CANVAS_ROWS = 90          # 4×5 块 = 64×90 格（rows 88–89 留空）
BLOCK_COLS, BLOCK_ROWS = 4, 5
BLOCK_W, BLOCK_H = 16, 18  # 每块 16×18 格 → 768×864 源 px
S = 48                    # 源 px/格（游戏 2× NEAREST 显示 = 96 设计 px/格）
SEED = 20261230

# 立物 name → (源图相对仓库路径, 运行时资源 key 字符串)
# 复用慈宁宫立物直接用 cining 路径与 'img.map.ch01.cining.standee.xxx' key（运行时从 ch01.cining 纹理取图）；
# 坤宁宫专属立物用 kunning/standees/ 原生透明图。源图一律只读、不改写、不缩放覆盖原文件。
STANDEE_SOURCES: dict[str, tuple[str, str]] = {
    "rockery": ("public/assets/img/map/ch01/cining/standees/rockery.webp", "img.map.ch01.cining.standee.rockery"),
    "hedge": ("public/assets/img/map/ch01/cining/standees/hedge-h.webp", "img.map.ch01.cining.standee.hedgeH"),
    "lantern": ("public/assets/img/map/ch01/cining/standees/lantern.webp", "img.map.ch01.cining.standee.lantern"),
    "tree-bloom": ("public/assets/img/map/ch01/cining/standees/tree-bloom.webp", "img.map.ch01.cining.standee.treeBloom"),
    "tree-bare": ("public/assets/img/map/ch01/cining/standees/tree-bare.webp", "img.map.ch01.cining.standee.treeBare"),
    "reeds": ("public/assets/img/map/ch01/cining/standees/reeds.webp", "img.map.ch01.cining.standee.reeds"),
    "peony": ("public/assets/img/map/ch01/cining/standees/peony-main.webp", "img.map.ch01.cining.standee.peonyMain"),
    "peony-white": ("public/assets/img/map/ch01/cining/standees/peony-white.webp", "img.map.ch01.cining.standee.peonyWhite"),
    "hosta": ("public/assets/img/map/ch01/cining/standees/hosta.webp", "img.map.ch01.cining.standee.hosta"),
    "flowerpot": ("public/assets/img/map/ch01/kunning/standees/flowerpot.webp", "img.map.ch01.kunning.standee.flowerpot"),
    "censer": ("public/assets/img/map/ch01/kunning/standees/censer.webp", "img.map.ch01.kunning.standee.censer"),
    "crane": ("public/assets/img/map/ch01/kunning/standees/crane.webp", "img.map.ch01.kunning.standee.crane"),
    "edict-pile": ("public/assets/img/map/ch01/kunning/standees/edict-pile.webp", "img.map.ch01.kunning.standee.edictPile"),
}
STANDEE_KEY = {name: key for name, (_path, key) in STANDEE_SOURCES.items()}

_SPRITE_CACHE: dict[str, Image.Image] = {}


def standee_image(name: str) -> Image.Image:
    """读取一张立物源图原始尺寸 RGBA（只读、不重写；探针与 preview 另按显示尺寸缩放副本）。"""
    if name not in STANDEE_SOURCES:
        raise SystemExit(f"未知立物类型 {name}（契约 15 种之外）")
    if name not in _SPRITE_CACHE:
        path = ROOT / STANDEE_SOURCES[name][0]
        if not path.exists():
            raise SystemExit(f"缺少立物源图 {path}")
        im = Image.open(path).convert("RGBA")
        if im.getchannel("A").getbbox() is None:
            raise SystemExit(f"立物 {name} alpha 为空: {path}")
        _SPRITE_CACHE[name] = im
    return _SPRITE_CACHE[name]


def standee_display_sprite(name: str, dw: int, dh: int, flip: bool = False) -> Image.Image:
    """按设计显示尺寸 (dw, dh) 返回在 S=48 源格画布上对应的 RGBA 图（尺寸 = (dw/2, dh/2)）。"""
    sp = standee_image(name)
    aw = max(1, int(round(dw / 2)))
    ah = max(1, int(round(dh / 2)))
    out = sp.resize((aw, ah), Image.LANCZOS) if sp.size != (aw, ah) else sp.copy()
    if flip:
        out = out.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    return out


def compute_standee_probes(name: str, c: int, r: int, w: int, h: int, flip: bool = False) -> list[dict]:
    """与运行时显示尺寸严格 1:1 的不透明探针（wgt≥0.05，最多取权重最高 36 格）。

    根底锚点 = `at` 格底边中心：x_src=(c+0.5)*S、y_src=(r+1)*S；`standee_display_sprite` 尺寸为 (w/2, h/2)。
    """
    disp = standee_display_sprite(name, w, h, flip)
    alpha_src = disp.getchannel("A")
    sw, sh = alpha_src.size
    x_src = (c + 0.5) * S
    y_src = (r + 1) * S
    left, top = x_src - sw / 2, y_src - sh
    import numpy as _np
    am = _np.array(alpha_src)
    probes: list[dict] = []
    r_start = max(0, int(math.floor(top / S)))
    r_end = min(ROWS - 1, int(math.floor((y_src - 1) / S)))
    c_start = max(0, int(math.floor(left / S)))
    c_end = min(COLS - 1, int(math.floor((left + sw - 1) / S)))
    for rr in range(r_start, r_end + 1):
        for cc in range(c_start, c_end + 1):
            lx0 = max(0, int(round(cc * S - left)))
            lx1 = min(sw, int(round((cc + 1) * S - left)))
            ly0 = max(0, int(round(rr * S - top)))
            ly1 = min(sh, int(round((rr + 1) * S - top)))
            if lx1 <= lx0 or ly1 <= ly0:
                continue
            cell_a = am[ly0:ly1, lx0:lx1]
            wgt = float((cell_a > 24).sum()) / float(S * S)
            if wgt >= 0.05:
                probes.append({"col": cc, "row": rr, "weight": round(min(1.5, wgt), 3)})
    probes.sort(key=lambda p: p["weight"], reverse=True)
    return probes[:36]


# ------------------------------------------------------------------ 解析 TS 真值
def _bracket_block(text: str, start: int, open_ch: str, close_ch: str) -> str:
    depth = 0
    i = start
    in_str = None
    while i < len(text):
        ch = text[i]
        if in_str:
            if ch == "\\":
                i += 2
                continue
            if ch == in_str:
                in_str = None
        elif ch in "'\"`":
            in_str = ch
        elif ch == open_ch:
            depth += 1
        elif ch == close_ch:
            depth -= 1
            if depth == 0:
                return text[start:i + 1]
        i += 1
    raise ValueError(f"unbalanced {open_ch}{close_ch}")


def grab_array(text: str, name: str) -> list[str]:
    m = re.search(rf"export const {name}\b[^=]*=\s*\[", text)
    if not m:
        return []
    block = _bracket_block(text, m.end() - 1, "[", "]")
    return [a or b or c for a, b, c in re.findall(r"'([^']*)'|\"([^\"]*)\"|`([^`]*)`", block)]


def grab_object(text: str, name: str) -> str:
    m = re.search(rf"export const {name}\b[^=]*=\s*\{{", text)
    if not m:
        return ""
    return _bracket_block(text, m.end() - 1, "{", "}")


def grab_objects(text: str, name: str) -> list[str]:
    m = re.search(rf"export const {name}\b[^=]*=\s*\[", text)
    if not m:
        return []
    block = _bracket_block(text, m.end() - 1, "[", "]")
    return re.findall(r"\{[^{}]*\}", block)


def parse_room(text: str) -> dict:
    rows = [s for s in grab_array(text, "KUNNING_ROOM_ASCII") if len(s) == COLS]
    terrain = [s for s in grab_array(text, "KUNNING_TERRAIN") if len(s) == COLS]
    assert len(rows) == ROWS, f"KUNNING_ROOM_ASCII rows {len(rows)}"
    assert len(terrain) == ROWS, f"KUNNING_TERRAIN rows {len(terrain)}"
    props = []
    for obj in grab_objects(text, "KUNNING_PROPS"):
        mn = re.search(r"name:\s*'([^']+)'", obj)
        ma = re.search(r"at:\s*\[\s*(\d+)\s*,\s*(\d+)\s*\]", obj)
        mw = re.search(r"w:\s*(\d+)", obj)
        mh = re.search(r"h:\s*(\d+)", obj)
        mf = re.search(r"flip:\s*(true|false)", obj)
        if mn and ma and mw and mh:
            props.append({
                "name": mn.group(1),
                "at": [int(ma.group(1)), int(ma.group(2))],
                "w": int(mw.group(1)), "h": int(mh.group(1)),
                "flip": bool(mf and mf.group(1) == "true"),
            })
    points: dict = {}
    pobj = grab_object(text, "KUNNING_POINTS")
    for key in ("spawn", "ciningReturn", "frontPoolCenter", "innerGate", "yangxinGate",
                "eavesdrop", "eavesdropWall", "wastePile", "southWestSafe", "bossDefeatRespawn"):
        m = re.search(rf"{key}:\s*\[\s*(\d+)\s*,\s*(\d+)\s*\]", pobj)
        if m:
            points[key] = [int(m.group(1)), int(m.group(2))]
    lions = []
    m = re.search(r"lions:\s*\[", pobj)
    if m:
        block = _bracket_block(pobj, m.end() - 1, "[", "]")
        lions = [[int(a), int(b)] for a, b in re.findall(r"\[\s*(\d+)\s*,\s*(\d+)\s*\]", block)]
    points["lions"] = lions
    zones = []
    for obj in grab_objects(text, "KUNNING_ZONES"):
        mid = re.search(r"id:\s*'([^']+)'", obj)
        mti = re.search(r"title:\s*'([^']+)'", obj)
        mre = re.search(r"rect:\s*\[\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\]", obj)
        if mid and mre:
            zones.append({"id": mid.group(1), "title": mti.group(1) if mti else mid.group(1),
                          "rect": [int(mre.group(i)) for i in range(1, 5)]})
    gates: dict[str, list[tuple[int, int]]] = {}
    gobj = grab_object(text, "KUNNING_GATES")
    for key in ("inner", "yangxin", "ciningDoor", "moonWest", "moonEast", "outerGate"):
        m = re.search(rf"{key}:\s*\[", gobj)
        if not m:
            continue
        block = _bracket_block(gobj, m.end() - 1, "[", "]")
        gates[key] = [(int(a), int(b)) for a, b in re.findall(r"(\d+)\s*,\s*(\d+)", block)]
    return {"rows": rows, "terrain": terrain, "props": props, "points": points, "zones": zones, "gates": gates}


def save_webp_atomic(img: Image.Image, path: Path, **kwargs) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    img.save(tmp, "WEBP", **kwargs)
    os.replace(tmp, path)


def biggest_components(cells: set[tuple[int, int]], min_size: int = 1) -> list[set[tuple[int, int]]]:
    seen: set[tuple[int, int]] = set()
    out: list[set[tuple[int, int]]] = []
    for cell in sorted(cells):
        if cell in seen:
            continue
        comp = {cell}
        seen.add(cell)
        stack = [cell]
        while stack:
            x, y = stack.pop()
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                n = (x + dx, y + dy)
                if n in cells and n not in seen:
                    seen.add(n)
                    comp.add(n)
                    stack.append(n)
        if len(comp) >= min_size:
            out.append(comp)
    return out


def mx(x: float) -> float:
    """关于中轴 x=32.5 格（tile 坐标）的镜像：x' = 65*S - x。"""
    return 65 * S - x


def alpha_composite_masked(dst: Image.Image, src_layer: Image.Image, mask: Image.Image) -> None:
    """把 src_layer 按 mask 有效区域 source-over 合成到 dst（dst 的不透明 alpha 永不被打穿）。"""
    sa = src_layer.getchannel("A")
    new_a = Image.composite(sa, Image.new("L", src_layer.size, 0), mask)
    out = src_layer.copy()
    out.putalpha(new_a)
    dst.alpha_composite(out)


class LayerCanvas:
    """对任意 RGBA Image 的安全画笔：半透明图元先画在小补丁层再 alpha_composite，绝不替换目标 alpha。"""

    def __init__(self, im: Image.Image, origin=(0, 0), scale: float = 1.0):
        self.im = im
        self.ox, self.oy = origin
        self.ss = scale

    def _box_px(self, box):
        s = self.ss
        return (int(round(box[0] * s)), int(round(box[1] * s)),
                int(round(box[2] * s)), int(round(box[3] * s)))

    def _run(self, bbox_px, draw_fn, pad=8):
        px0 = max(0, bbox_px[0] - pad)
        py0 = max(0, bbox_px[1] - pad)
        px1 = min(self.im.width, bbox_px[2] + pad)
        py1 = min(self.im.height, bbox_px[3] + pad)
        if px1 <= px0 or py1 <= py0:
            return
        layer = Image.new("RGBA", (px1 - px0, py1 - py0), (0, 0, 0, 0))
        draw_fn(ImageDraw.Draw(layer), px0 - self.ox, py0 - self.oy)
        self.im.alpha_composite(layer, (px0, py0))

    def rect(self, box, fill=None, outline=None, width=1):
        b = self._box_px(box)
        if b[2] < b[0] or b[3] < b[1]:
            return
        w = max(1, int(round(width * self.ss)))
        self._run(b, lambda d, ox, oy: d.rectangle((b[0] - ox, b[1] - oy, b[2] - ox, b[3] - oy), fill=fill, outline=outline, width=w), 6 + w)

    def line(self, pts, fill, width=1):
        s = self.ss
        pp = [(int(round(x * s)), int(round(y * s))) for x, y in pts]
        xs = [q[0] for q in pp]; ys = [q[1] for q in pp]
        w = max(1, int(round(width * s)))
        self._run((min(xs), min(ys), max(xs), max(ys)), lambda d, ox, oy: d.line([(x - ox, y - oy) for x, y in pp], fill=fill, width=w), 6 + w)

    def ellipse(self, box, fill=None, outline=None, width=1):
        b = self._box_px(box)
        w = max(1, int(round(width * self.ss)))
        self._run(b, lambda d, ox, oy: d.ellipse((b[0] - ox, b[1] - oy, b[2] - ox, b[3] - oy), fill=fill, outline=outline, width=w), 6 + w)

    def rrect(self, box, radius, fill=None, outline=None, width=1):
        b = self._box_px(box)
        w = max(1, int(round(width * self.ss)))
        r = int(round(radius * self.ss))
        self._run(b, lambda d, ox, oy: d.rounded_rectangle((b[0] - ox, b[1] - oy, b[2] - ox, b[3] - oy), radius=r, fill=fill, outline=outline, width=w), 6 + w)


# ------------------------------------------------------------------ 2× 超采样绘图小助手
class D2:
    """2× 超采样画布：所有图元都用局部小补丁做 source-over 真 alpha 合成（Pillow ImageDraw 会直接替换 alpha 打孔，这里规避）。"""

    def __init__(self, w_src: float, h_src: float):
        self.w = int(round(w_src * 2))
        self.h = int(round(h_src * 2))
        self.img = Image.new("RGBA", (self.w, self.h), (0, 0, 0, 0))

    def _patch(self, bbox_src: Sequence[float], draw_fn, pad_px: int = 12) -> None:
        xs, ys = bbox_src[0::2], bbox_src[1::2]
        px0 = max(0, int(math.floor(min(xs) * 2)) - pad_px)
        py0 = max(0, int(math.floor(min(ys) * 2)) - pad_px)
        px1 = min(self.w, int(math.ceil(max(xs) * 2)) + pad_px)
        py1 = min(self.h, int(math.ceil(max(ys) * 2)) + pad_px)
        if px1 <= px0 or py1 <= py0:
            return
        layer = Image.new("RGBA", (px1 - px0, py1 - py0), (0, 0, 0, 0))
        draw_fn(ImageDraw.Draw(layer), px0, py0)
        self.img.alpha_composite(layer, (px0, py0))

    def rect(self, box: Sequence[float], fill=None, outline=None, width: float = 1):
        if box[2] < box[0] or box[3] < box[1]:
            return
        wpx = max(1, int(round(width * 2)))

        def fn(d, ox, oy):
            b = (int(round(box[0] * 2)) - ox, int(round(box[1] * 2)) - oy,
                 int(round(box[2] * 2)) - ox, int(round(box[3] * 2)) - oy)
            d.rectangle(b, fill=fill, outline=outline, width=wpx)
        self._patch(box, fn, 8 + wpx * 2)

    def rrect(self, box: Sequence[float], radius: float, fill=None, outline=None, width: float = 1):
        if box[2] < box[0] or box[3] < box[1]:
            return
        wpx = max(1, int(round(width * 2)))
        rpx = int(round(radius * 2))

        def fn(d, ox, oy):
            b = (int(round(box[0] * 2)) - ox, int(round(box[1] * 2)) - oy,
                 int(round(box[2] * 2)) - ox, int(round(box[3] * 2)) - oy)
            d.rounded_rectangle(b, radius=rpx, fill=fill, outline=outline, width=wpx)
        self._patch(box, fn, 8 + wpx * 2)

    def rrect_raw(self, x0: int, y0: int, x1: int, y1: int, r: float, fill, outline, width: float):
        self.rrect((x0 / 2, y0 / 2, x1 / 2, y1 / 2), r / 2, fill, outline, width / 2)

    def poly(self, pts: Sequence[tuple[float, float]], fill=None, outline=None):
        xs = [p[0] for p in pts]
        ys = [p[1] for p in pts]

        def fn(d, ox, oy):
            p = [(int(round(x * 2)) - ox, int(round(y * 2)) - oy) for x, y in pts]
            d.polygon(p, fill=fill)
            if outline is not None:
                d.line(p + [p[0]], fill=outline, width=2)
        self._patch((min(xs), min(ys), max(xs), max(ys)), fn, 12)

    def line(self, pts: Sequence[tuple[float, float]], fill, width: float = 1):
        xs = [p[0] for p in pts]
        ys = [p[1] for p in pts]
        wpx = max(1, int(round(width * 2)))

        def fn(d, ox, oy):
            p = [(int(round(x * 2)) - ox, int(round(y * 2)) - oy) for x, y in pts]
            d.line(p, fill=fill, width=wpx)
        self._patch((min(xs), min(ys), max(xs), max(ys)), fn, 10 + wpx)

    def ellipse(self, box: Sequence[float], fill=None, outline=None, width: float = 1):
        wpx = max(1, int(round(width * 2)))

        def fn(d, ox, oy):
            b = (int(round(box[0] * 2)) - ox, int(round(box[1] * 2)) - oy,
                 int(round(box[2] * 2)) - ox, int(round(box[3] * 2)) - oy)
            d.ellipse(b, fill=fill, outline=outline, width=wpx)
        self._patch(box, fn, 8 + wpx * 2)

    def arc(self, box: Sequence[float], start: float, end: float, fill, width: float = 1):
        wpx = max(1, int(round(width * 2)))

        def fn(d, ox, oy):
            b = (int(round(box[0] * 2)) - ox, int(round(box[1] * 2)) - oy,
                 int(round(box[2] * 2)) - ox, int(round(box[3] * 2)) - oy)
            d.arc(b, start, end, fill=fill, width=wpx)
        self._patch(box, fn, 8 + wpx * 2)

    def finish(self) -> Image.Image:
        return self.img.resize((self.w // 2, self.h // 2), Image.LANCZOS)


def mix3(a: Sequence[int], b: Sequence[int], t: float) -> tuple[int, int, int]:
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(3))


def jitter3(c: Sequence[int], rng, amt: int = 4) -> tuple[int, int, int]:
    d = rng.randint(-amt, amt)
    return (max(0, min(255, c[0] + d)), max(0, min(255, c[1] + d)), max(0, min(255, c[2] + d)))


# ------------------------------------------------------------------ 地面砖（超采样材质）
def road_tile(c: int, r: int) -> Image.Image:
    """宫砖御路 s：暖调细墁宫砖（大砖顺砌错缝，暖金灰而非冷灰蓝跑道）。"""
    W = S * 2
    im = Image.new("RGBA", (W, W), (132, 104, 68, 255))
    d = ImageDraw.Draw(im, "RGBA")
    rng = rng_for(SEED, 101, c, r)
    bw, bh = 96, 48
    pal = [(190, 156, 108), (184, 150, 104), (196, 162, 112), (180, 147, 102), (186, 154, 110)]
    for k in range(2):
        gy = r * 2 + k
        oy = k * bh
        off = 48 if gy % 2 else 0
        start = ((c * W - off) // bw) * bw + off - bw
        for bx in range(start, c * W + W + bw, bw):
            col = jitter3(rng.choice(pal), rng, 4)
            lx = bx - c * W
            d.rectangle((lx + 1, oy + 1, lx + bw - 2, oy + bh - 2), fill=col + (255,))
            d.line((lx + 2, oy + 2, lx + bw - 3, oy + 2), fill=(210, 196, 168, 95), width=2)
            d.line((lx + bw - 3, oy + 2, lx + bw - 3, oy + bh - 3), fill=(104, 92, 76, 110), width=2)
            d.line((lx + 2, oy + bh - 3, lx + bw - 3, oy + bh - 3), fill=(104, 92, 76, 130), width=2)
    return im.resize((S, S), Image.LANCZOS)


def marble_tile(c: int, r: int, bridge: bool = False) -> Image.Image:
    """汉白玉台基/御桥 t、b：浅色白石大板（整格顺缝少拼块，干净玉白、低对比纹理）。"""
    W = S * 2
    im = Image.new("RGBA", (W, W), (146, 143, 130, 255))
    d = ImageDraw.Draw(im, "RGBA")
    rng = rng_for(SEED, 202 if bridge else 203, c, r)
    # 每格两皮各一整块大白石板，错缝半格
    pal = [(214, 210, 195), (209, 205, 191), (218, 214, 199), (205, 201, 188)]
    bw = 96
    for k in range(2):
        gy = r * 2 + k
        oy = k * 48
        off = 48 if (gy % 2 and not bridge) else (48 if (gy % 2) else 0)
        if bridge:
            off = 0 if k == 0 else 48
        start = ((c * W - off) // bw) * bw + off - bw
        for bx in range(start, c * W + W + bw, bw):
            col = jitter3(rng.choice(pal), rng, 2)
            lx = bx - c * W
            d.rectangle((lx + 1, oy + 1, lx + bw - 2, oy + 46), fill=col + (255,))
            d.line((lx + 2, oy + 3, lx + bw - 4, oy + 3), fill=(246, 243, 230, 120), width=2)
            d.line((lx + 3, oy + 4, lx + 3, oy + 44), fill=(244, 240, 226, 90), width=2)
            d.line((lx + 4, oy + 45, lx + bw - 4, oy + 45), fill=(128, 126, 114, 95), width=2)
    return im.resize((S, S), Image.LANCZOS)


def threshold_stone_tile(c: int, r: int) -> Image.Image:
    """门槛石 d：横向抛光白石门槛板（两道横板顺门宽铺，绝不用竖条像栅栏）。"""
    W = S * 2
    im = Image.new("RGBA", (W, W), (136, 134, 122, 255))
    d = ImageDraw.Draw(im, "RGBA")
    for k in range(2):
        oy = k * 48
        col = (210, 206, 192, 255) if k != 1 else (218, 214, 200, 255)
        d.rectangle((3, oy + 3, W - 4, oy + 44), fill=col)
        d.line((5, oy + 5, W - 6, oy + 5), fill=(246, 242, 226, 190), width=3)
        d.line((5, oy + 42, W - 6, oy + 42), fill=(112, 110, 100, 170), width=3)
    return im.resize((S, S), Image.LANCZOS)


def red_carpet_tile(c: int, r: int) -> Image.Image:
    """正殿内殿红毯 ~：深朱红绒面 + 极淡菱纹织理。"""
    W = S * 2
    im = Image.new("RGBA", (W, W), (128, 28, 30, 255))
    d = ImageDraw.Draw(im, "RGBA")
    rng = rng_for(SEED, 303, c, r)
    for _ in range(60):
        x, y = rng.randrange(0, W), rng.randrange(0, W)
        d.point((x, y), fill=(158, 42, 40, 120))
    for k in range(-2, 5):
        off = k * 32 + (16 if r % 2 else 0)
        d.line((off, 0, off + W, W), fill=(168, 62, 52, 28), width=2)
        d.line((off, W, off + W, 0), fill=(168, 62, 52, 24), width=2)
    return im.resize((S, S), Image.LANCZOS)


# ------------------------------------------------------------------ 花圃白石牙石围边
def draw_flowerbed_curbs(img: Image.Image, terrain: list[str]) -> None:
    layer = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer, "RGBA")

    def is_g(c: int, r: int) -> bool:
        return 0 <= c < COLS and 0 <= r < ROWS and terrain[r][c] == "g"

    cw = 6  # 牙石宽度（源 px）
    for r in range(ROWS):
        for c in range(COLS):
            if terrain[r][c] != "g":
                continue
            x, y = c * S, r * S
            # 石边内投柔影（落在土面上，不越出花圃）
            if not is_g(c + 1, r):
                d.rectangle((x + S - cw - 3, y, x + S - cw - 1, y + S - 1), fill=(24, 32, 22, 60))
            if not is_g(c - 1, r):
                d.rectangle((x + cw, y, x + cw + 2, y + S - 1), fill=(24, 32, 22, 60))
            if not is_g(c, r + 1):
                d.rectangle((x, y + S - cw - 3, x + S - 1, y + S - cw - 1), fill=(24, 32, 22, 60))
            if not is_g(c, r - 1):
                d.rectangle((x, y + cw, x + S - 1, y + cw + 2), fill=(24, 32, 22, 60))

            stone = rgba((198, 194, 178))
            hi = rgba((240, 236, 220), 220)
            seam = rgba((126, 124, 112), 170)
            edge = rgba((110, 110, 100), 190)
            if not is_g(c - 1, r):
                d.rectangle((x, y, x + cw - 1, y + S - 1), fill=stone)
                d.line((x + 1, y, x + 1, y + S), fill=hi, width=1)
                d.line((x + cw - 1, y, x + cw - 1, y + S), fill=seam, width=1)
                d.line((x, y, x, y + S), fill=edge, width=1)
                for gy in range(y + 8, y + S, 16):
                    if not is_g(c, (gy // S)) and gy == y:
                        continue
                    d.line((x, gy, x + cw - 1, gy), fill=seam, width=1)
            if not is_g(c + 1, r):
                d.rectangle((x + S - cw, y, x + S - 1, y + S - 1), fill=stone)
                d.line((x + S - cw + 1, y, x + S - cw + 1, y + S), fill=hi, width=1)
                d.line((x + S - 1, y, x + S - 1, y + S), fill=edge, width=1)
                for gy in range(y + 16, y + S, 16):
                    d.line((x + S - cw, gy, x + S - 1, gy), fill=seam, width=1)
            if not is_g(c, r - 1):
                d.rectangle((x, y, x + S - 1, y + cw - 1), fill=stone)
                d.line((x, y + 1, x + S, y + 1), fill=hi, width=1)
                d.line((x, y + cw - 1, x + S, y + cw - 1), fill=seam, width=1)
                d.line((x, y, x + S, y), fill=edge, width=1)
                for gx in range(x + 16, x + S, 16):
                    d.line((gx, y, gx, y + cw - 1), fill=seam, width=1)
            if not is_g(c, r + 1):
                d.rectangle((x, y + S - cw, x + S - 1, y + S - 1), fill=stone)
                d.line((x, y + S - cw + 1, x + S, y + S - cw + 1), fill=hi, width=1)
                d.line((x, y + S - 1, x + S, y + S - 1), fill=edge, width=1)
                for gx in range(x + 8, x + S, 16):
                    d.line((gx, y + S - cw, gx, y + S - 1), fill=seam, width=1)

            # 外凸角整石角柱（盖住十字接缝）
            n_w, n_e = not is_g(c - 1, r), not is_g(c + 1, r)
            n_n, n_s = not is_g(c, r - 1), not is_g(c, r + 1)
            corners: list[tuple[int, int]] = []
            if n_w and n_n:
                corners.append((x, y))
            if n_e and n_n:
                corners.append((x + S - 8, y))
            if n_w and n_s:
                corners.append((x, y + S - 8))
            if n_e and n_s:
                corners.append((x + S - 8, y + S - 8))
            for cx0, cy0 in corners:
                d.rectangle((cx0, cy0, cx0 + 7, cy0 + 7), fill=rgba((210, 206, 190)))
                d.rectangle((cx0 + 1, cy0 + 1, cx0 + 6, cy0 + 6), outline=hi, width=1)
                d.rectangle((cx0, cy0, cx0 + 7, cy0 + 7), outline=edge, width=1)
    img.alpha_composite(layer)


# ------------------------------------------------------------------ 御桥桥面与栏板地栿
def draw_imperial_bridge(img: Image.Image, terrain: list[str], water: set[tuple[int, int]]) -> None:
    bridge_cells = [(c, r) for r in range(ROWS) for c in range(COLS) if terrain[r][c] == "b"]
    if not bridge_cells:
        return
    for (c, r) in bridge_cells:
        img.alpha_composite(marble_tile(c, r, bridge=True), (c * S, r * S))
    layer = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer, "RGBA")
    bset = set(bridge_cells)
    for (c, r) in bridge_cells:
        x, y = c * S, r * S
        # 两侧临水：简洁白石寻杖栏板条（无外凸齿，板缝克制）
        if (c - 1, r) in water:
            d.rectangle((x, y, x + 5, y + S - 1), fill=rgba((202, 198, 184)))
            d.rectangle((x + 1, y, x + 4, y + S - 1), fill=rgba((222, 218, 204)))
            d.line((x + 1, y, x + 1, y + S), fill=rgba((248, 245, 232), 220), width=1)
            d.line((x + 5, y, x + 5, y + S), fill=rgba((110, 110, 100), 150), width=1)
            d.line((x, y + S - 1, x + 5, y + S - 1), fill=rgba((150, 148, 136), 120), width=1)
        if (c + 1, r) in water:
            d.rectangle((x + S - 6, y, x + S - 1, y + S - 1), fill=rgba((202, 198, 184)))
            d.rectangle((x + S - 4, y, x + S - 2, y + S - 1), fill=rgba((222, 218, 204)))
            d.line((x + S - 3, y, x + S - 3, y + S), fill=rgba((248, 245, 232), 210), width=1)
            d.line((x + S - 6, y, x + S - 6, y + S), fill=rgba((110, 110, 100), 150), width=1)
            d.line((x + S - 5, y + S - 1, x + S, y + S - 1), fill=rgba((150, 148, 136), 120), width=1)
        # 桥头踏步线（北端与南端与干岸相接处）
        if (c, r - 1) not in bset and terrain[r - 1][c] != "w":
            d.line((x, y, x + S, y), fill=rgba((240, 236, 220)), width=2)
            d.line((x, y + 5, x + S, y + 5), fill=rgba((136, 134, 120)), width=1)
        if (c, r + 1) not in bset and terrain[r + 1][c] != "w":
            d.line((x, y + S - 6, x + S, y + S - 6), fill=rgba((136, 134, 120)), width=1)
            d.line((x, y + S - 5, x + S, y + S - 5), fill=rgba((242, 238, 222), 180), width=1)
            d.line((x, y + S - 1, x + S, y + S - 1), fill=rgba((136, 134, 120)), width=2)
    img.alpha_composite(layer)


def draw_courtyard_walls(img: Image.Image, wall_cells: set[tuple[int, int]], all_walls: set[tuple[int, int]],
                         doors: set[tuple[int, int]]) -> None:
    """按墙段走向连续绘制朱红宫墙 + 深黛青琉璃墙帽 + 汉白玉下碱（每段整画，杜绝逐格红杠梯子纹）。"""
    if not wall_cells:
        return
    wset = set(wall_cells)

    # 1) 墙外柔和落影（独立图层合成）
    shadow = Image.new("RGBA", img.size, (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    for (c, r) in sorted(wset):
        x, y = c * S, r * S
        if (c, r + 1) not in all_walls:
            sd.rectangle((x - 2, y + S - 1, x + S + 2, y + S + 10), fill=(14, 20, 24, 105))
        if (c + 1, r) not in all_walls:
            sd.rectangle((x + S - 1, y, x + S + 7, y + S), fill=(14, 20, 24, 75))
        if (c - 1, r) not in all_walls:
            sd.rectangle((x - 6, y, x + 1, y + S), fill=(14, 20, 24, 45))
    img.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(3.0)))

    # 2) 格级横竖走向判定
    orient: dict[tuple[int, int], str] = {}
    for (c, r) in wset:
        hl = 1
        cc = c - 1
        while (cc, r) in wset:
            hl += 1; cc -= 1
        cc = c + 1
        while (cc, r) in wset:
            hl += 1; cc += 1
        vl = 1
        rr = r - 1
        while (c, rr) in wset:
            vl += 1; rr -= 1
        rr = r + 1
        while (c, rr) in wset:
            vl += 1; rr += 1
        orient[(c, r)] = "v" if vl >= hl else "h"

    def collect_bands(kind: str) -> list[tuple[int, int, int, int]]:
        cells = {cell for cell in wset if orient[cell] == kind}
        segs: list[tuple[int, int, int, int]] = []
        if kind == "v":
            for c in range(COLS):
                r = 0
                while r < ROWS:
                    if (c, r) not in cells:
                        r += 1
                        continue
                    r0 = r
                    while r < ROWS and (c, r) in cells:
                        r += 1
                    segs.append((c, r0, c, r - 1))
        else:
            for r in range(ROWS):
                c = 0
                while c < COLS:
                    if (c, r) not in cells:
                        c += 1
                        continue
                    c0 = c
                    while c < COLS and (c, r) in cells:
                        c += 1
                    segs.append((c0, r, c - 1, r))
        segs_set = set(segs)
        used: set[tuple[int, int, int, int]] = set()
        merged: list[tuple[int, int, int, int]] = []
        for s in segs:
            if s in used:
                continue
            c0, r0, c1, r1 = s
            if kind == "v":
                nc1 = c1
                while (nc1 + 1, r0, nc1 + 1, r1) in segs_set and (nc1 + 1, r0, nc1 + 1, r1) not in used:
                    nc1 += 1
                band = (c0, r0, nc1, r1)
                for cc in range(c0, nc1 + 1):
                    used.add((cc, r0, cc, r1))
            else:
                nr1 = r1
                while (c0, nr1 + 1, c1, nr1 + 1) in segs_set and (c0, nr1 + 1, c1, nr1 + 1) not in used:
                    nr1 += 1
                band = (c0, r0, c1, nr1)
                for rr in range(r0, nr1 + 1):
                    used.add((c0, rr, c1, rr))
            # 横向带向左右各扩到相邻墙格（覆盖转角 v 格；随后 H 在 V 之后绘制，转角处形成连续朱墙身）
            if kind == "h":
                nc0, nc1 = band[0], band[2]
                while nc0 - 1 >= 0 and (nc0 - 1, band[1]) in wset:
                    nc0 -= 1
                while nc1 + 1 < COLS and (nc1 + 1, band[3]) in wset:
                    nc1 += 1
                band = (nc0, band[1], nc1, band[3])
            merged.append(band)
        # 合并扩展后彼此重叠的 h 带（保证同色同段连续）
        if kind == "h":
            merged.sort(key=lambda b: (b[1], b[0]))
            dedup: list[tuple[int, int, int, int]] = []
            for b in merged:
                if dedup and b[1] == dedup[-1][1] and b[3] == dedup[-1][3] and b[0] <= dedup[-1][2] + 1:
                    prev = dedup[-1]
                    dedup[-1] = (prev[0], prev[1], max(prev[2], b[2]), prev[3])
                else:
                    dedup.append(b)
            merged = dedup
        return merged

    v_bands = collect_bands("v")
    h_bands = collect_bands("h")
    cov = {(c, r) for (a, b, e, f) in v_bands + h_bands for c in range(a, e + 1) for r in range(b, f + 1)}
    for (c, r) in sorted(wset - cov):
        v_bands.append((c, r, c, r))

    def draw_v_band(c0: int, r0: int, c1: int, r1: int) -> None:
        x0, y0, x1, y1 = c0 * S, r0 * S, (c1 + 1) * S, (r1 + 1) * S
        W, H = x1 - x0, y1 - y0
        bim = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        bc = LayerCanvas(bim, origin=(0, 0))
        # 西侧暗红背棱（连续竖带）
        back_w = max(3.0, min(5.0, W * 0.1))
        cap_w = max(9.0, min(14.0, W * 0.27))
        cx0 = back_w
        cx1 = cx0 + cap_w
        # 东侧连续宽朱红主墙身（横向柔和受光渐变：左暗右亮再入微暗脚线）
        red_x0, red_x1 = cx1, W - 4
        red_grad = Image.new("RGBA", (max(1, int(math.ceil(red_x1 - red_x0))), H), (0, 0, 0, 0))
        rg_d = ImageDraw.Draw(red_grad)
        for xx in range(red_grad.size[0]):
            t = xx / max(1.0, red_grad.size[0])
            col = mix3((146, 44, 36), (186, 66, 50), min(1.0, t * 1.2))
            rg_d.line((xx, 0, xx, H), fill=col + (255,), width=1)
        bim.alpha_composite(red_grad, (int(round(red_x0)), 0))
        bc.rect((0, 0, back_w, H), fill=(108, 32, 28, 255))
        # 墙身轻微斑驳（纵向很淡，无横向红带梯子）
        rngw = rng_for(SEED, 459, c0, r0, c1, r1)
        for _ in range(max(6, int(H // 18))):
            pyw = rngw.uniform(0, H)
            pxw = rngw.uniform(red_x0 + 2, red_x1 - 8)
            bc.ellipse((pxw, pyw, pxw + rngw.uniform(5, 11), pyw + 2.2), fill=(110, 32, 26, 22))
        # 东侧连续白石下碱窄边与墙根细线
        bc.rect((W - 4, 0, W, H), fill=(192, 188, 174, 255))
        bc.line([(W - 4, 0), (W - 4, H)], fill=(110, 104, 94, 190), width=1)

        # 深黛青琉璃墙帽（连续中脊、瓦垄节，纵向连续）
        cw = max(6.0, cx1 - cx0)
        cap = Image.new("RGBA", (int(math.ceil(cw)) + 2, H), (0, 0, 0, 0))
        cd = ImageDraw.Draw(cap)
        mid = cap.size[0] / 2
        for xx in range(cap.size[0]):
            t = abs(xx - mid) / max(1.0, mid)
            col = mix3((62, 84, 90), (34, 50, 56), min(1.0, t))
            cd.line((xx, 0, xx, H), fill=col + (255,), width=1)
        # 竖向筒瓦垄线（连续不断）
        for xx in range(2, int(cw), 7):
            if abs(xx - mid) > 3.2:
                cd.line((xx, 0, xx, H), fill=(24, 38, 44, 130), width=1)
                cd.line((xx + 1, 0, xx + 1, H), fill=(104, 128, 132, 90), width=1)
        # 横向瓦当节（淡，极细，绝不做红带）
        for yy in range(6, H - 3, 9):
            cd.line((1, yy, cap.size[0] - 2, yy), fill=(22, 34, 40, 55), width=1)
        # 中脊
        cd.rectangle((mid - 3, 0, mid + 3, H), fill=(64, 86, 92, 255))
        cd.line((mid - 2.5, 0, mid - 2.5, H), fill=(140, 160, 162, 220), width=1)
        cd.line((mid + 2.5, 0, mid + 2.5, H), fill=(20, 32, 38, 230), width=1)
        bim.alpha_composite(cap, (int(round(cx0)) - 1, 0))
        # 瓦帽檐口线脚（与红墙身交接处细金灰线，不横穿）
        bc.line([(cx1, 0), (cx1, H)], fill=(214, 196, 150, 150), width=1)

        # 仅在真实断开端画端头封口（无邻墙才收口）
        if all((cc, r0 - 1) not in all_walls for cc in range(c0, c1 + 1)):
            bc.rect((0, 0, W, 4), fill=(42, 58, 64, 255))
            bc.line([(0, 4), (W, 4)], fill=(168, 166, 152, 255), width=1)
        if all((cc, r1 + 1) not in all_walls for cc in range(c0, c1 + 1)):
            bc.rect((0, H - 4, W, H), fill=(182, 180, 166, 255))
            bc.line([(0, H - 4), (W, H - 4)], fill=(110, 110, 100, 255), width=1)
        img.alpha_composite(bim, (x0, y0))
        # 2026-12-30：真实断开端补汉白玉端柱 + 黛瓦帽（不再让墙段平头截断像倒地的红白栏杆）
        if all((cc, r0 - 1) not in all_walls for cc in range(c0, c1 + 1)):
            _pier_v(x0, x1, y0, True)
        if all((cc, r1 + 1) not in all_walls for cc in range(c0, c1 + 1)):
            _pier_v(x0, x1, y1, False)

    def draw_h_band(c0: int, r0: int, c1: int, r1: int) -> None:
        x0, y0, x1, y1 = c0 * S, r0 * S, (c1 + 1) * S, (r1 + 1) * S
        W, H = x1 - x0, y1 - y0
        bim = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        bc = LayerCanvas(bim, origin=(0, 0))
        plinth_h = max(5.0, min(12.0, H * 0.20))
        cap_h = max(11.0, min(26.0, H * 0.38))
        py0 = H - plinth_h
        body_top = cap_h - 1.5

        # 朱红墙身（局部渐变画在独立层再合成）
        grad = Image.new("RGBA", (W, max(1, int(math.ceil(py0 - body_top)) + 1)), (0, 0, 0, 0))
        gd = ImageDraw.Draw(grad)
        for yy in range(grad.size[1]):
            t = yy / max(1.0, grad.size[1])
            gd.line((0, yy, W, yy), fill=mix3((138, 44, 36), (170, 62, 48), t) + (255,), width=1)
        bim.alpha_composite(grad, (0, int(round(body_top))))
        # 檐下柔和阴影（独立层合成）
        bc.rect((0, body_top, W, body_top + 5), fill=(70, 20, 18, 70))
        rng = rng_for(SEED, 442, c0, r0, c1, r1)
        for _ in range(max(4, int(W // 14))):
            px = rng.uniform(2, W - 12)
            py = rng.uniform(body_top + 7, max(body_top + 8, py0 - 4))
            bc.ellipse((px, py, px + rng.uniform(5, 12), py + 2.5), fill=(112, 34, 30, 26))

        # 汉白玉下碱（错缝石块）
        bc.rect((0, py0, W, H), fill=(180, 178, 164, 255))
        for bx in range(0, W, 22):
            col = (194, 192, 178) if (bx // 22) % 2 == 0 else (184, 182, 168)
            bc.rect((bx + 1, py0 + 1, min(W, bx + 21), H - 1), fill=col + (255,))
            bc.line([(bx, py0), (bx, H)], fill=(106, 108, 100, 140), width=1)
        bc.line([(0, py0), (W, py0)], fill=(232, 228, 212, 230), width=1)
        bc.line([(0, H - 1), (W, H - 1)], fill=(88, 90, 82, 210), width=1)
        bc.rect((0, body_top - 1, W, body_top + 1.5), fill=(192, 188, 172, 255))

        # 深黛青琉璃墙帽（双坡连续正脊 + 筒瓦竖垄）
        cap_y1 = body_top - 1
        cap = Image.new("RGBA", (W, max(1, int(math.ceil(cap_y1)))), (0, 0, 0, 0))
        cd = ImageDraw.Draw(cap)
        ch = cap.size[1]
        ridge_y = ch * 0.5
        for yy in range(ch):
            t = abs(yy - ridge_y) / max(1.0, ch * 0.5)
            col = mix3((62, 84, 90), (34, 50, 56), min(1.0, t))
            cd.line((0, yy, W, yy), fill=col + (255,), width=1)
        for sx in range(2, W - 2, 8):
            cd.line((sx, 1, sx, ch - 1), fill=(20, 32, 38, 150), width=1)
            cd.line((sx + 2, ridge_y, sx + 2, ch - 1), fill=(102, 126, 130, 115), width=1)
        cd.rectangle((0, ridge_y - 2, W, ridge_y + 2), fill=(64, 86, 92, 255))
        cd.line((0, ridge_y - 2, W, ridge_y - 2), fill=(136, 156, 158, 210), width=1)
        cd.line((0, ridge_y + 2, W, ridge_y + 2), fill=(20, 32, 38, 220), width=1)
        for ex in range(4, W - 3, 8):
            cd.ellipse((ex - 2.3, ch - 2.6, ex + 2.3, ch + 2.0), fill=(98, 120, 124, 255), outline=(30, 46, 52, 255))
        bim.alpha_composite(cap, (0, 0))

        if all((c0 - 1, rr) not in all_walls for rr in range(r0, r1 + 1)):
            bc.line([(1, 0), (1, H)], fill=(32, 44, 48, 200), width=2)
        if all((c1 + 1, rr) not in all_walls for rr in range(r0, r1 + 1)):
            bc.line([(W - 1, 0), (W - 1, H)], fill=(32, 44, 48, 200), width=2)
        img.alpha_composite(bim, (x0, y0))
        if all((c0 - 1, rr) not in all_walls for rr in range(r0, r1 + 1)):
            _pier_h(x0, y0, y1, True)
        if all((c1 + 1, rr) not in all_walls for rr in range(r0, r1 + 1)):
            _pier_h(x1, y0, y1, False)

    def _pier_v(x0: int, x1: int, y_edge: int, top: bool) -> None:
        """竖向墙自由端：白石端柱（宽随墙厚、高 24 源 px）+ 端头黛瓦帽，压住原来 4px 的平切封口。"""
        pw, ph = x1 - x0, 24
        px0, px1 = x0 + 1, x1 - 1
        py0 = y_edge if top else y_edge - ph
        py1 = py0 + ph
        layer = Image.new("RGBA", img.size, (0, 0, 0, 0))
        dd = ImageDraw.Draw(layer)
        dd.rounded_rectangle((px0 + 2, py0 + 3, px1 + 2, py1 + 3), radius=4, fill=(10, 16, 22, 80))
        dd.rounded_rectangle((px0, py0 + 4, px1, py1), radius=4, fill=rgba((196, 192, 178)))
        dd.rounded_rectangle((px0 + 3, py0 + 8, px1 - 3, py1 - 3), radius=3, fill=rgba((228, 224, 208)))
        dd.line((px0 + 4, py0 + 10, px1 - 4, py0 + 10), fill=rgba((250, 246, 232), 190), width=1)
        cap = (px0 - 1, py0, px1 + 1, py0 + 9) if top else (px0 - 1, py1 - 9, px1 + 1, py1)
        dd.rounded_rectangle(cap, radius=3, fill=rgba((58, 80, 88)))
        dd.line((cap[0] + 3, cap[1] + 2, cap[2] - 3, cap[1] + 2), fill=rgba((138, 158, 160), 210), width=1)
        dd.line((cap[0] + 2, cap[3] - 1, cap[2] - 2, cap[3] - 1), fill=rgba((22, 34, 40), 190), width=1)
        img.alpha_composite(layer)

    def _pier_h(x_edge: int, y0: int, y1: int, left: bool) -> None:
        """横向墙自由端：白石端柱（宽 24 源 px、高随墙厚）+ 端头黛瓦帽。"""
        pw, ph = 24, y1 - y0
        px0 = x_edge if left else x_edge - pw
        px1 = px0 + pw
        py0, py1 = y0 + 1, y1 - 1
        layer = Image.new("RGBA", img.size, (0, 0, 0, 0))
        dd = ImageDraw.Draw(layer)
        dd.rounded_rectangle((px0 + 2, py0 + 3, px1 + 2, py1 + 3), radius=4, fill=(10, 16, 22, 80))
        dd.rounded_rectangle((px0 + 4, py0, px1, py1), radius=4, fill=rgba((196, 192, 178)))
        dd.rounded_rectangle((px0 + 8, py0 + 3, px1 - 3, py1 - 3), radius=3, fill=rgba((228, 224, 208)))
        dd.line((px0 + 10, py0 + 4, px0 + 10, py1 - 4), fill=rgba((250, 246, 232), 190), width=1)
        cap = (px0, py0 - 1, px0 + 9, py1 + 1) if left else (px1 - 9, py0 - 1, px1, py1 + 1)
        dd.rounded_rectangle(cap, radius=3, fill=rgba((58, 80, 88)))
        dd.line((cap[0] + 2, cap[1] + 3, cap[0] + 2, cap[3] - 3), fill=rgba((138, 158, 160), 210), width=1)
        dd.line((cap[2] - 1, cap[1] + 2, cap[2] - 1, cap[3] - 2), fill=rgba((22, 34, 40), 190), width=1)
        img.alpha_composite(layer)

    for band in sorted(v_bands, key=lambda b: (b[1], b[0])):
        draw_v_band(*band)
    for band in sorted(h_bands, key=lambda b: (b[1], b[0])):
        draw_h_band(*band)


def draw_skywell_lanes(img: Image.Image, lane_cells: set[tuple[int, int]], roof_block_cells: set[tuple[int, int]],
                       all_walls: set[tuple[int, int]]) -> None:
    if not lane_cells:
        return
    lset = set(lane_cells)
    layer = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer, "RGBA")
    rng = rng_for(SEED, 510)
    for (c, r) in sorted(lset):
        x, y = c * S, r * S
        col = jitter3((66, 78, 82), rng, 4)
        d.rectangle((x, y, x + S - 1, y + S - 1), fill=col + (255,))
        # 错缝小方砖缝
        for oy in (0, 24):
            off = 12 if ((r * 2 + oy // 24) % 2) else 0
            d.line((x, y + oy, x + S, y + oy), fill=(38, 48, 52, 150), width=1)
            for gx in range(x + off, x + S, 24):
                d.line((gx, y + oy, gx, min(y + S, y + oy + 24)), fill=(38, 48, 52, 130), width=1)
        # 排水暗沟中线：沿主要走向
        horiz = (c - 1, r) in lset or (c + 1, r) in lset
        if horiz and (r % 2 == 0 or (c, r - 1) not in lset):
            d.rectangle((x, y + 21, x + S, y + 26), fill=(40, 52, 58, 190))
            d.line((x, y + 21, x + S, y + 21), fill=(106, 122, 124, 120), width=1)
            d.line((x, y + 26, x + S, y + 26), fill=(96, 112, 116, 100), width=1)
        if not horiz and ((c, r - 1) not in lset or r % 2 == 0):
            d.rectangle((x + 21, y, x + 26, y + S), fill=(40, 52, 58, 190))
            d.line((x + 21, y, x + 21, y + S), fill=(106, 122, 124, 120), width=1)
        # 邻屋面一侧的天沟青石压边与屋面落影
        for dc, dr, box_sh, box_st in (
            (0, -1, (x, y, x + S - 1, y + 9), (x, y, x + S - 1, y + 3)),
            (0, 1, (x, y + S - 10, x + S - 1, y + S - 1), (x, y + S - 4, x + S - 1, y + S - 1)),
            (-1, 0, (x, y, x + 8, y + S - 1), (x, y, x + 3, y + S - 1)),
            (1, 0, (x + S - 9, y, x + S - 1, y + S - 1), (x + S - 4, y, x + S - 1, y + S - 1)),
        ):
            if (c + dc, r + dr) in roof_block_cells:
                d.rectangle(box_sh, fill=(12, 20, 26, 95))
                d.rectangle(box_st, fill=(140, 146, 142, 150))
            elif (c + dc, r + dr) not in all_walls:
                # 邻巷外地面（一般不会出现）轻阴影
                pass
    img.alpha_composite(layer)


# ------------------------------------------------------------------ 深黛筒瓦屋面分块（悬山青瓦 · 大瓦垄 · 正脊吻兽 · 檐口瓦当）
def draw_slate_roof_block(img: Image.Image, box_tiles: tuple[int, int, int, int], *,
                          facing: str = "south", seed_off: int = 0) -> None:
    """2026-12-30 二次审图重绘：去掉旧版放射状斜脊细线（实机像空调散热片/铁皮雨棚），
    改为传统悬山青瓦屋面：一条正脊、两坡平行大瓦垄（间距约 9.5 源 px = 19 设计 px）、
    横向瓦节、正脊吻兽、檐口朱红檐板 + 瓦当圆盘 + 白石滴水。全部 2× 超采样一次合成。"""
    c0, r0, c1, r1 = box_tiles
    x0, y0, x1, y1 = c0 * S, r0 * S, (c1 + 1) * S, (r1 + 1) * S
    W, H = x1 - x0, y1 - y0
    rng = rng_for(SEED, 600, seed_off, c0, r0)
    sc = 2
    lay = Image.new("RGBA", (W * sc, H * sc), (0, 0, 0, 0))
    d = ImageDraw.Draw(lay, "RGBA")

    def pp(pts):
        return [(int(round(x * sc)), int(round(y * sc))) for x, y in pts]

    def line(pts, fill, width=1.0):
        d.line(pp(pts), fill=fill, width=max(1, int(round(width * sc))))

    def rect(box, fill=None, outline=None, width=1.0):
        d.rectangle([int(round(v * sc)) for v in box], fill=fill, outline=outline, width=max(1, int(round(width * sc))))

    def ellipse(box, fill=None, outline=None, width=1.0):
        d.ellipse([int(round(v * sc)) for v in box], fill=fill, outline=outline, width=max(1, int(round(width * sc))))

    def poly(pts, fill=None, outline=None, width=1.0):
        p2 = pp(pts)
        d.polygon(p2, fill=fill)
        if outline is not None:
            d.line(p2 + [p2[0]], fill=outline, width=max(1, int(round(width * sc))))

    def grad_y(a: float, b: float, c_top, c_bot, xa: float = 2.0, xb: float | None = None) -> None:
        xb = (W - 2.0) if xb is None else xb
        ya, yb = int(round(a * sc)), int(round(b * sc))
        xa2, xb2 = int(round(xa * sc)), int(round(xb * sc))
        for py in range(ya, max(ya, yb)):
            t = (py - ya) / max(1, yb - ya - 1)
            col = jitter3(mix3(c_top, c_bot, t), rng, 2)
            d.line((xa2, py, xb2, py), fill=col + (255,), width=1)

    def grad_x(a: float, b: float, c_l, c_r, ya: float = 2.0, yb: float | None = None) -> None:
        yb = (H - 2.0) if yb is None else yb
        xa, xb = int(round(a * sc)), int(round(b * sc))
        ya2, yb2 = int(round(ya * sc)), int(round(yb * sc))
        for px in range(xa, max(xa, xb)):
            t = (px - xa) / max(1, xb - xa - 1)
            col = jitter3(mix3(c_l, c_r, t), rng, 2)
            d.line((px, ya2, px, yb2), fill=col + (255,), width=1)

    # 整块深黛底（绝不露棕底板）
    rect((0, 0, W, H), fill=(34, 50, 58, 255))

    H_ORIENT = W >= H + 0.5
    if H_ORIENT:
        ridge_y = H * 0.36 if facing != "north" else H * 0.64
        eave_south = facing != "north"
        eave_band = 14.0
        if eave_south:
            far = (2.0, ridge_y - 4.6)
            near = (ridge_y + 4.6, H - eave_band - 1.0)
            grad_y(far[0], far[1] + 1, (33, 49, 57), (45, 64, 72))
            grad_y(near[0], near[1] + 1, (56, 78, 86), (73, 97, 104))
            slopes = [far, near]
        else:
            near = (eave_band + 1.0, ridge_y - 4.6)
            far = (ridge_y + 4.6, H - 2.0)
            grad_y(near[0], near[1] + 1, (68, 92, 100), (51, 71, 79))
            grad_y(far[0], far[1] + 1, (44, 62, 70), (35, 51, 59))
            slopes = [near, far]

        inset = 5.0
        n_rib = max(4, int(round((W - 2 * inset) / 9.5)))
        step = (W - 2 * inset) / n_rib
        for st, ed in slopes:
            n_row = max(1, int(round((ed - st) / 9.0)))
            for k in range(1, n_row):
                yy = st + (ed - st) * k / n_row
                line([(2.5, yy), (W - 2.5, yy)], fill=(16, 28, 34, 42), width=0.8)
            for i in range(n_rib + 1):
                xx = inset + step * i
                line([(xx - 1.0, st), (xx - 1.0, ed)], fill=(18, 30, 36, 140), width=1.25)
                line([(xx + 1.25, st), (xx + 1.25, ed)], fill=(134, 158, 162, 100), width=1.0)
                for k in range(1, n_row):
                    yy = st + (ed - st) * k / n_row
                    line([(xx - 1.8, yy), (xx + 2.0, yy)], fill=(16, 28, 34, 85), width=1.0)

        # 正脊 + 吻兽端饰
        rect((6, ridge_y - 4.6, W - 6, ridge_y + 4.6), fill=(31, 47, 55, 255), outline=(15, 27, 33, 255), width=1.2)
        rect((8, ridge_y - 3.5, W - 8, ridge_y - 1.7), fill=(100, 122, 128, 225))
        line([(7, ridge_y + 2.8), (W - 7, ridge_y + 2.8)], fill=(15, 27, 33, 215), width=1.0)
        tick = max(7.0, step * 0.8)
        xx = 17.0
        while xx < W - 15:
            line([(xx, ridge_y - 1.4), (xx, ridge_y + 1.9)], fill=(20, 34, 40, 150), width=0.9)
            xx += tick
        for ex, sgn in ((11.0, 1.0), (W - 11.0, -1.0)):
            poly([(ex - sgn * 3.0, ridge_y + 4.6), (ex - sgn * 4.0, ridge_y - 3.5), (ex + sgn * 0.5, ridge_y - 10.5),
                  (ex + sgn * 5.0, ridge_y - 9.0), (ex + sgn * 6.4, ridge_y - 2.5), (ex + sgn * 3.8, ridge_y + 4.6)],
                 fill=(58, 80, 88, 255), outline=(15, 27, 33, 240), width=1.1)
            line([(ex + sgn * 0.4, ridge_y - 0.5), (ex + sgn * 2.2, ridge_y - 8.0)], fill=(154, 174, 172, 185), width=1.0)

        # 两侧山墙压边（深黛色，不再用浅灰外框把屋面围成「垫子」）
        rect((0, 2, 3.2, H - 2), fill=(44, 62, 70, 255))
        rect((W - 3.2, 2, W, H - 2), fill=(52, 72, 80, 255))
        line([(1.1, 4), (1.1, H - 4)], fill=(112, 136, 140, 150), width=0.8)
        line([(W - 1.1, 4), (W - 1.1, H - 4)], fill=(18, 30, 36, 180), width=0.8)

        # 檐口：朱红檐板 + 圆瓦当 + 白石滴水
        if eave_south:
            fascia = (H - eave_band, H - 6.0)
            rect((2, fascia[0], W - 2, fascia[1]), fill=(150, 52, 40, 255))
            rect((2, fascia[0], W - 2, fascia[0] + 2.4), fill=(94, 30, 26, 200))
            line([(2, fascia[0] - 0.2), (W - 2, fascia[0] - 0.2)], fill=(234, 192, 112, 185), width=1.0)
            cy = (fascia[0] + fascia[1]) / 2
            for i in range(n_rib + 1):
                cx = inset + step * i
                ellipse((cx - 3.0, cy - 3.0, cx + 3.0, cy + 3.0), fill=(112, 136, 140, 255), outline=(24, 40, 46, 255), width=1.0)
                ellipse((cx - 1.2, cy - 1.3, cx + 1.1, cy + 1.0), fill=(192, 210, 206, 220))
            rect((2, H - 5.6, W - 2, H - 2), fill=(200, 197, 182, 255))
            line([(2, H - 5.6), (W - 2, H - 5.6)], fill=(106, 106, 96, 180), width=0.8)
        else:
            rect((2, 5.6, W - 2, 2 + eave_band), fill=(150, 52, 40, 255))
            rect((2, 2 + eave_band - 2.4, W - 2, 2 + eave_band), fill=(94, 30, 26, 215))
            line([(2, 2 + eave_band + 0.2), (W - 2, 2 + eave_band + 0.2)], fill=(234, 192, 112, 185), width=1.0)
            cy = (5.6 + 2 + eave_band) / 2
            for i in range(n_rib + 1):
                cx = inset + step * i
                ellipse((cx - 3.0, cy - 3.0, cx + 3.0, cy + 3.0), fill=(112, 136, 140, 255), outline=(24, 40, 46, 255), width=1.0)
                ellipse((cx - 1.2, cy - 1.3, cx + 1.1, cy + 1.0), fill=(192, 210, 206, 220))
            rect((2, 2, W - 2, 5.6), fill=(200, 197, 182, 255))
            line([(2, 5.6), (W - 2, 5.6)], fill=(106, 106, 96, 180), width=0.8)
    else:
        # 竖向廊庑/值房：正脊竖置，两坡平行横瓦垄
        ridge_x = W * 0.44
        eave_band = 14.0
        left = (2.0, ridge_x - 4.6)
        right = (ridge_x + 4.6, W - eave_band - 1.0)
        grad_x(left[0], left[1] + 1, (42, 60, 68), (58, 80, 88))
        grad_x(right[0], right[1] + 1, (64, 86, 94), (47, 67, 75))
        inset_y = 5.0
        n_rib = max(3, int(round((H - 2 * inset_y) / 9.5)))
        step = (H - 2 * inset_y) / n_rib
        for st, ed in (left, right):
            n_col = max(1, int(round((ed - st) / 9.0)))
            for k in range(1, n_col):
                xx = st + (ed - st) * k / n_col
                line([(xx, 2.5), (xx, H - 2.5)], fill=(16, 28, 34, 38), width=0.8)
            for i in range(n_rib + 1):
                yy = inset_y + step * i
                line([(st, yy - 1.0), (ed, yy - 1.0)], fill=(18, 30, 36, 135), width=1.25)
                line([(st, yy + 1.25), (ed, yy + 1.25)], fill=(134, 158, 162, 100), width=1.0)
                for k in range(1, n_col):
                    xx = st + (ed - st) * k / n_col
                    line([(xx, yy - 1.8), (xx, yy + 2.0)], fill=(16, 28, 34, 82), width=1.0)

        # 竖正脊 + 上下吻兽
        rect((ridge_x - 4.6, 6, ridge_x + 4.6, H - 6), fill=(31, 47, 55, 255), outline=(15, 27, 33, 255), width=1.2)
        rect((ridge_x - 3.5, 8, ridge_x - 1.7, H - 8), fill=(96, 118, 124, 225))
        line([(ridge_x + 2.8, 7), (ridge_x + 2.8, H - 7)], fill=(15, 27, 33, 210), width=1.0)
        tick = max(7.0, step * 0.8)
        yy = 17.0
        while yy < H - 15:
            line([(ridge_x - 1.4, yy), (ridge_x + 1.9, yy)], fill=(20, 34, 40, 150), width=0.9)
            yy += tick
        for ey, sgn in ((11.0, 1.0), (H - 11.0, -1.0)):
            poly([(ridge_x - 4.6, ey - sgn * 3.0), (ridge_x + 3.4, ey - sgn * 4.0), (ridge_x + 9.6, ey + sgn * 0.6),
                  (ridge_x + 8.0, ey + sgn * 5.4), (ridge_x + 1.8, ey + sgn * 6.0), (ridge_x - 4.6, ey + sgn * 3.8)],
                 fill=(58, 80, 88, 255), outline=(15, 27, 33, 240), width=1.1)
            line([(ridge_x + 1.0, ey + sgn * 0.4), (ridge_x + 7.4, ey + sgn * 2.2)], fill=(154, 174, 172, 185), width=1.0)

        # 上下端压边（深黛色）
        rect((2, 0, W - 2, 3.0), fill=(44, 62, 70, 255))
        rect((2, H - 3.0, W - 2, H), fill=(38, 54, 62, 255))
        line([(4, 1.1), (W - 4, 1.1)], fill=(112, 136, 140, 150), width=0.8)
        line([(4, H - 1.1), (W - 4, H - 1.1)], fill=(16, 28, 34, 180), width=0.8)

        # 东檐（右侧）：朱红檐板 + 瓦当 + 白石滴水
        rect((W - eave_band, 2, W - 5.0, H - 2), fill=(150, 52, 40, 255))
        rect((W - eave_band, 2, W - eave_band + 2.2, H - 2), fill=(94, 30, 26, 195))
        line([(W - eave_band - 0.2, 2), (W - eave_band - 0.2, H - 2)], fill=(234, 192, 112, 185), width=1.0)
        cx = (W - eave_band + W - 5.0) / 2
        for i in range(n_rib + 1):
            cy = inset_y + step * i
            ellipse((cx - 3.0, cy - 3.0, cx + 3.0, cy + 3.0), fill=(112, 136, 140, 255), outline=(24, 40, 46, 255), width=1.0)
            ellipse((cx - 1.2, cy - 1.3, cx + 1.1, cy + 1.0), fill=(192, 210, 206, 220))
        rect((W - 5.0, 2, W - 2, H - 2), fill=(200, 197, 182, 255))
        line([(W - 5.0, 2), (W - 5.0, H - 2)], fill=(106, 106, 96, 180), width=0.8)

    img.alpha_composite(lay.resize((W, H), Image.LANCZOS), (x0, y0))

    # 屋面向南/向东落影（轻，不遮挡邻巷地砖）
    sh = Image.new("RGBA", img.size, (0, 0, 0, 0))
    sd = ImageDraw.Draw(sh)
    sd.rectangle((x0 + 2, y1 - 2, x1 - 2, y1 + 9), fill=(10, 16, 22, 92))
    sd.rectangle((x1 - 2, y0 + 2, x1 + 6, y1 - 2), fill=(10, 16, 22, 56))
    img.alpha_composite(sh.filter(ImageFilter.GaussianBlur(3.2)))


def draw_kunning_main_hall(img: Image.Image, walls: set[tuple[int, int]], inner_gate: set[tuple[int, int]]) -> None:
    # 全图画布副本，最后按掩膜只贴回允许格（墙格 # 与门罩墙格），绝不把柱/匾画到可走格上。
    base_copy = img.copy()
    allow = Image.new("L", img.size, 0)
    am = ImageDraw.Draw(allow)
    # 掩膜：主殿自身全部 # 格 + 左右相邻天沟 # 格（容纳飞檐挑出）
    for (c, r) in walls:
        if 20 <= c <= 44 and 2 <= r <= 22:
            am.rectangle((c * S, r * S, (c + 1) * S - 1, (r + 1) * S - 1), fill=255)

    # 2× 超采样整层（只画主殿局部，先铺一块底再叠）
    # 画布局部框：cols 19..45（x: 19*S..46*S），rows 1..22（y: 1*S..23*S）
    LX, LY = 19 * S, 1 * S
    LW, LH = (46 - 19) * S, (23 - 1) * S
    u = D2(LW, LH)

    def X(x_tile: float) -> float:
        return x_tile * S - LX

    def Y(y_tile: float) -> float:
        return y_tile * S - LY

    # 底面保持透明（只把屋面/立面实体画到对应像素，再按正殿自身 # 格掩膜贴回，外部天沟零污染）。

    # ---- 金琉璃筒瓦坡面绘制工具 ----
    def glazed_slope(pts, rib_top_a, rib_top_b, rib_bot_a, rib_bot_b, n_ribs, tone="front", seed=1):
        rng = rng_for(SEED, 700, seed)
        base_a = (198, 144, 56) if tone == "front" else (162, 114, 44)
        base_b = (222, 170, 78) if tone == "front" else (180, 130, 52)
        mask = Image.new("L", u.img.size, 0)
        md = ImageDraw.Draw(mask)
        md.polygon([(int(round(x * 2)), int(round(y * 2))) for x, y in pts], fill=255)

        base_layer = Image.new("RGBA", u.img.size, (0, 0, 0, 0))
        bd = ImageDraw.Draw(base_layer)
        ys = [p[1] for p in pts]
        yy0, yy1 = int(max(0, min(ys) * 2)), int(min(u.h, max(ys) * 2 + 4))
        for py in range(yy0, yy1):
            t = (py / 2 - min(ys)) / max(1.0, (max(ys) - min(ys)))
            col = mix3(base_a, base_b, t * 0.85)
            bd.line((0, py, u.w, py), fill=col + (255,), width=1)

        # 瓦垄单独画在一层（瓦垄彼此平行不重叠，可直接画；随后整体 alpha_composite 到坡面底色上）
        rib_layer = Image.new("RGBA", u.img.size, (0, 0, 0, 0))
        rd = ImageDraw.Draw(rib_layer)
        for i in range(n_ribs + 1):
            f = i / n_ribs
            tx0 = rib_top_a[0] + (rib_top_b[0] - rib_top_a[0]) * f
            ty0 = rib_top_a[1] + (rib_top_b[1] - rib_top_a[1]) * f
            tx1 = rib_bot_a[0] + (rib_bot_b[0] - rib_bot_a[0]) * f
            ty1 = rib_bot_a[1] + (rib_bot_b[1] - rib_bot_a[1]) * f
            rd.line(((tx0 * 2, ty0 * 2), (tx1 * 2, ty1 * 2)), fill=(110, 72, 26, 200), width=3)
            rd.line((((tx0 + 1.6) * 2, ty0 * 2), ((tx1 + 1.8) * 2, ty1 * 2)), fill=(248, 210, 120, 215), width=3)
            rd.line((((tx0 + 3.2) * 2, ty0 * 2), ((tx1 + 3.4) * 2, ty1 * 2)), fill=(182, 128, 48, 150), width=2)
        base_layer.alpha_composite(rib_layer)

        # 瓦节与旧瓦深浅斑再画到独立覆盖层（互不重叠画，叠到已有不透明坡面上）
        ov = Image.new("RGBA", u.img.size, (0, 0, 0, 0))
        od = ImageDraw.Draw(ov)
        for k in range(1, 14):
            t = k / 14
            ax = rib_top_a[0] + (rib_bot_a[0] - rib_top_a[0]) * t
            ay = rib_top_a[1] + (rib_bot_a[1] - rib_top_a[1]) * t
            bx = rib_top_b[0] + (rib_bot_b[0] - rib_top_b[0]) * t
            by = rib_top_b[1] + (rib_bot_b[1] - rib_top_b[1]) * t
            od.line((ax * 2, ay * 2, bx * 2, by * 2), fill=(128, 86, 30, 34), width=2)
        for _ in range(max(5, n_ribs // 5)):
            f = rng.uniform(0.08, 0.92)
            t = rng.uniform(0.15, 0.85)
            ax = (rib_top_a[0] + (rib_top_b[0] - rib_top_a[0]) * f) * (1 - t) + (rib_bot_a[0] + (rib_bot_b[0] - rib_bot_a[0]) * f) * t
            ay = (rib_top_a[1] + (rib_top_b[1] - rib_top_a[1]) * f) * (1 - t) + (rib_bot_a[1] + (rib_bot_b[1] - rib_top_a[1]) * f) * t
            od.ellipse(((ax - 3) * 2, (ay - 5) * 2, (ax + 3) * 2, (ay + 6) * 2), fill=(122, 82, 30, 28))
        base_layer.alpha_composite(ov)
        alpha_composite_masked(u.img, base_layer, mask)

    # ================= 上檐（重檐上檐，庑殿/歇山大屋顶） =================
    YR = 3.2
    YE1 = 10.5
    Rx0, Rx1 = 24.5, 40.5
    # 大殿建筑体量底衬：深黛筒瓦裙房屋面（有真实瓦垄/瓦节纹理，金瓦大屋顶坐在连续屋面群上，四周绝无纯棕块）
    slate_bg = D2(LW, LH)
    for k in range(44):
        yy = 2.0 + k * 0.24
        slate_bg.line(((X(20.0), Y(yy)), (X(45.0), Y(yy))), fill=(44, 62, 70, 255), width=12)
    for k in range(170):
        xx = 20.05 + k * 0.15
        slate_bg.line(((X(xx), Y(2.0)), (X(xx), Y(15.95))), fill=(26, 40, 46, 220), width=2)
        slate_bg.line(((X(xx + 0.04), Y(2.0)), (X(xx + 0.04), Y(15.95))), fill=(92, 116, 122, 150), width=1.5)
    u.img.alpha_composite(slate_bg.img)
    # 金琉璃屋面外延金边（与裙房交接的飞檐线）
    u.line(((X(20.0), Y(2.08)), (X(23.4), Y(2.08))), fill=(222, 172, 78, 255), width=3)
    u.line(((X(41.6), Y(2.08)), (X(45.0), Y(2.08))), fill=(222, 172, 78, 255), width=3)
    # 北坡（后坡金瓦厚度）
    glazed_slope(
        [(X(23.4), Y(2.05)), (X(41.6), Y(2.05)), (X(Rx1), Y(YR)), (X(Rx0), Y(YR))],
        (X(23.4), Y(2.05)), (X(41.6), Y(2.05)),
        (X(Rx0), Y(YR)), (X(Rx1), Y(YR)), n_ribs=84, tone="hip", seed=10,
    )
    # 左右庑殿垂坡（与正脊端点及前主坡边严丝合缝相接）
    glazed_slope(
        [(X(Rx0), Y(YR)), (X(23.4), Y(2.05)), (X(19.7), Y(7.6)), (X(21.2), Y(YE1))],
        (X(Rx0), Y(YR)), (X(23.4), Y(2.05)),
        (X(21.2), Y(YE1)), (X(19.7), Y(7.6)), n_ribs=22, tone="hip", seed=11,
    )
    glazed_slope(
        [(X(Rx1), Y(YR)), (X(41.6), Y(2.05)), (X(45.3), Y(7.6)), (X(43.8), Y(YE1))],
        (X(Rx1), Y(YR)), (X(41.6), Y(2.05)),
        (X(43.8), Y(YE1)), (X(45.3), Y(7.6)), n_ribs=22, tone="hip", seed=12,
    )
    # 前主坡大梯形
    glazed_slope(
        [(X(Rx0), Y(YR)), (X(Rx1), Y(YR)), (X(43.8), Y(YE1)), (X(21.2), Y(YE1))],
        (X(Rx0), Y(YR)), (X(Rx1), Y(YR)),
        (X(21.2), Y(YE1)), (X(43.8), Y(YE1)), n_ribs=116, tone="front", seed=13,
    )

    # 垂脊/戗脊（四角斜脊，粗金多层 + 脊兽小点）
    def hip_ridge(p0: tuple[float, float], p1: tuple[float, float], w: float = 10.0) -> None:
        u.line([p0, p1], fill=(92, 56, 20, 255), width=w + 4)
        u.line([p0, p1], fill=(206, 152, 62, 255), width=w)
        off = (-1.5, -1.5)
        u.line([(p0[0] + off[0], p0[1] + off[1]), (p1[0] + off[0], p1[1] + off[1])], fill=(252, 222, 140, 235), width=w * 0.36)
        # 垂兽/小跑点缀（沿脊下段 3 枚金兽）
        for t in (0.62, 0.74, 0.86):
            px = p0[0] + (p1[0] - p0[0]) * t
            py = p0[1] + (p1[1] - p0[1]) * t
            u.ellipse((px - 3.6, py - 3.2, px + 3.6, py + 3.2), fill=(250, 218, 132, 255), outline=(112, 72, 24, 220), width=1)

    hip_ridge((X(Rx0), Y(YR)), (X(21.0), Y(YE1 - 0.15)), 9.0)
    hip_ridge((X(Rx1), Y(YR)), (X(44.0), Y(YE1 - 0.15)), 9.0)
    hip_ridge((X(24.8), Y(2.2)), (X(19.7), Y(8.6)), 7.0)
    hip_ridge((X(40.2), Y(2.2)), (X(45.3), Y(8.6)), 7.0)

    # 粗金正脊横贯 + 两端鸱吻翘脊
    u.rrect((X(24.1), Y(YR - 0.19), X(40.9), Y(YR + 0.19)), 4, fill=(124, 82, 30, 255), outline=(86, 54, 18, 255), width=2)
    u.rect((X(24.3), Y(YR - 0.12), X(40.7), Y(YR + 0.05)), fill=(222, 172, 78, 255))
    u.line(((X(24.4), Y(YR - 0.09)), (X(40.6), Y(YR - 0.09))), fill=(252, 226, 148, 255), width=2.4)
    for k in range(25):
        tx = 24.7 + k * 0.64
        u.rect((X(tx), Y(YR - 0.02), X(tx + 0.24), Y(YR + 0.12)), fill=(168, 116, 42, 210))
    # 鸱吻（左右翘角龙吻，非文字）
    for end_x, sgn in ((Rx0, 1), (Rx1, -1)):
        pts_t = [
            (end_x - sgn * 0.45, YR + 0.16), (end_x - sgn * 0.32, YR - 0.32),
            (end_x - sgn * 0.42, YR - 0.78), (end_x - sgn * 0.12, YR - 1.05),
            (end_x + sgn * 0.16, YR - 0.86), (end_x + sgn * 0.05, YR - 0.52),
            (end_x + sgn * 0.34, YR - 0.34), (end_x + sgn * 0.42, YR + 0.16),
        ]
        pts = [(X(px), Y(py)) for px, py in pts_t]
        u.poly(pts, fill=(224, 174, 80, 255), outline=(96, 60, 20, 255))
        u.line([(X(end_x - sgn * 0.22), Y(YR - 0.1)), (X(end_x - sgn * 0.3), Y(YR - 0.72)),
                (X(end_x - sgn * 0.1), Y(YR - 0.92))], fill=(252, 228, 152, 255), width=2.6)
        u.ellipse((X(end_x - sgn * 0.08) - 4, Y(YR - 0.56) - 4, X(end_x - sgn * 0.08) + 4, Y(YR - 0.56) + 4),
                  fill=(110, 66, 20, 255), outline=(252, 224, 144, 230), width=1)

    # ---- 上檐檐口：飞椽檐板 + 瓦当滴水 + 斗拱彩画层 ----
    def eave_line(y_t: float, x_l: float, x_r: float, upturn: float, label: str) -> float:
        # 檐口曲线（两端微翘）：用分段折线近似，左右翘起 upturn 格
        n = 80
        pts_top = []
        for i in range(n + 1):
            f = i / n
            xx = x_l + (x_r - x_l) * f
            edge = max(0.0, (abs(xx - 32.5) - 10.5) / 2.5)
            yy = y_t - upturn * min(1.0, edge) ** 2
            pts_top.append((X(xx), Y(yy)))
        poly_pts = pts_top + [(X(x_r), Y(y_t + 0.22)), (X(x_l), Y(y_t + 0.22))]
        u.poly(poly_pts, fill=(104, 54, 22, 255))
        u.line(pts_top, fill=(250, 214, 124, 255), width=2)
        # 瓦当圆盘 + 滴水尖（沿檐口排布，随起翘微调）
        step_t = 0.25
        xx = x_l + 0.15
        idx = 0
        while xx < x_r - 0.1:
            edge = max(0.0, (abs(xx - 32.5) - 10.5) / 2.5)
            yy = y_t - upturn * min(1.0, edge) ** 2 + 0.08
            cxp, cyp = X(xx), Y(yy)
            u.ellipse((cxp - 4.6, cyp - 4.2, cxp + 4.6, cyp + 4.2), fill=(236, 190, 96, 255), outline=(110, 70, 24, 255), width=1)
            u.ellipse((cxp - 1.8, cyp - 1.8, cxp + 1.8, cyp + 1.8), fill=(150, 98, 34, 255))
            # 滴水三角
            u.poly([(cxp + 5.5, cyp - 2), (cxp + 10.5, cyp - 2), (cxp + 8, cyp + 5.5)], fill=(210, 160, 70, 255), outline=(112, 72, 26, 200))
            xx += step_t
            idx += 1
        return y_t + 0.22

    after_e1 = eave_line(YE1, 20.0, 45.0, 0.32, "upper")

    # 斗拱带（朱红/石绿/靛青/描金交替小斗拱块，纯几何无文字）
    dgc_y0 = YE1 + 0.22
    u.rect((X(19.8), Y(dgc_y0), X(45.2), Y(dgc_y0 + 0.72)), fill=(66, 30, 22, 255))
    for k in range(24):
        tx = 20.2 + k * 1.04
        cx0, cy0 = X(tx), Y(dgc_y0 + 0.06)
        # 坐斗
        u.rect((cx0 - 7, cy0, cx0 + 7, cy0 + 8), fill=(196, 66, 44, 255), outline=(56, 24, 18, 255), width=1)
        # 华拱/翘（石绿描金）
        u.rect((cx0 - 13, cy0 + 7, cx0 + 13, cy0 + 14), fill=(52, 102, 92, 255), outline=(222, 176, 88, 230), width=1)
        # 上层拱
        u.rect((cx0 - 18, cy0 + 13, cx0 + 18, cy0 + 21), fill=(44, 84, 112, 255), outline=(222, 176, 88, 220), width=1)
        u.rect((cx0 - 5, cy0 + 15, cx0 + 5, cy0 + 21), fill=(226, 178, 90, 255))

    # 重檐之间平板枋 / 金漆额枋带（旋子彩画色块）
    bf_y0 = dgc_y0 + 0.72
    u.rect((X(20.2), Y(bf_y0), X(44.8), Y(bf_y0 + 0.68)), fill=(146, 44, 34, 255))
    u.line(((X(20.2), Y(bf_y0 + 0.06)), (X(44.8), Y(bf_y0 + 0.06))), fill=(238, 192, 104, 255), width=2)
    u.line(((X(20.2), Y(bf_y0 + 0.62)), (X(44.8), Y(bf_y0 + 0.62))), fill=(238, 192, 104, 255), width=2)
    for k in range(11):
        tx = 20.6 + k * 2.2
        cxp = X(tx + 1.0)
        u.rect((cx0 - 34 if False else cxp - 34, Y(bf_y0 + 0.16), cxp + 34, Y(bf_y0 + 0.52)), fill=(38, 86, 104, 255))
        u.ellipse((cxp - 10, Y(bf_y0 + 0.2), cxp + 10, Y(bf_y0 + 0.48)), fill=(68, 128, 108, 255), outline=(232, 186, 98, 230), width=2)
        u.ellipse((cxp - 3.5, Y(bf_y0 + 0.27), cxp + 3.5, Y(bf_y0 + 0.41)), fill=(236, 190, 96, 255))

    # ================= 下檐（副阶重檐，rows 12–14） =================
    YL_TOP = bf_y0 + 0.66
    YE2 = 14.35
    glazed_slope(
        [(X(21.6), Y(YL_TOP)), (X(43.4), Y(YL_TOP)), (X(44.6), Y(YE2)), (X(20.4), Y(YE2))],
        (X(21.6), Y(YL_TOP)), (X(43.4), Y(YL_TOP)),
        (X(20.4), Y(YE2)), (X(44.6), Y(YE2)), n_ribs=110, tone="front", seed=21,
    )
    # 下檐两侧小戗角（两侧山面余隙先铺金琉璃，不留棕角）
    u.poly([(X(20.0), Y(YL_TOP - 0.3)), (X(21.6), Y(YL_TOP)), (X(20.4), Y(YE2)), (X(20.0), Y(YE2))], fill=(176, 126, 48, 255))
    u.poly([(X(45.0), Y(YL_TOP - 0.3)), (X(43.4), Y(YL_TOP)), (X(44.6), Y(YE2)), (X(45.0), Y(YE2))], fill=(176, 126, 48, 255))
    u.poly([(X(21.6), Y(YL_TOP)), (X(20.4), Y(YE2)), (X(19.4), Y(YE2 - 0.35))], fill=(164, 114, 44, 255))
    u.poly([(X(43.4), Y(YL_TOP)), (X(44.6), Y(YE2)), (X(45.6), Y(YE2 - 0.35))], fill=(164, 114, 44, 255))
    hip_ridge((X(21.6), Y(YL_TOP)), (X(20.2), Y(YE2 - 0.05)), 8.0)
    hip_ridge((X(43.4), Y(YL_TOP)), (X(44.8), Y(YE2 - 0.05)), 8.0)
    eave_line(YE2, 19.4, 45.6, 0.34, "lower")
    # row 15 下檐底深漆额枋衬底（全部落在正殿 row 15 # 墙格内，避免灰石底色露出）
    u.rect((X(20.0), Y(YE2 - 0.15), X(45.0), Y(15.96)), fill=(84, 38, 26, 255))
    u.line(((X(20.0), Y(15.88)), (X(45.0), Y(15.88))), fill=(212, 166, 82, 200), width=2)
    # 深檐影（投在 row 15 墙格内，全部 # 区域）
    sh_top = YE2 + 0.22
    for i in range(14):
        a = int(165 * (1 - i / 14) ** 1.4)
        u.line(((X(20.0), Y(sh_top + i * 0.055)), (X(45.0), Y(sh_top + i * 0.055))), fill=(38, 20, 12, a), width=4)

    # ================= 描金匾框（挂在 row 15 # 墙格内，无任何汉字） =================
    pl_cx = X(32.5)
    pl_y0, pl_y1 = Y(14.66), Y(15.86)
    pl_w = 5.5 * S  # 264 源 px 宽
    # 匾后柔影
    sh_l = Image.new("RGBA", u.img.size, (0, 0, 0, 0))
    # 注意 sh_l 在 2× 超采样空间：x 与 y 坐标都必须乘 2（之前 x 漏乘 2 导致阴影漂到匾额左上方）
    ImageDraw.Draw(sh_l).rounded_rectangle(
        ((pl_cx - pl_w / 2) * 2 - 8, pl_y0 * 2 - 6, (pl_cx + pl_w / 2) * 2 + 8, pl_y1 * 2 + 8),
        radius=16, fill=(16, 10, 6, 120)
    )
    sh_l = sh_l.filter(ImageFilter.GaussianBlur(6))
    u.img.alpha_composite(sh_l)
    # 挂环
    for gx in (pl_cx - pl_w * 0.32, pl_cx + pl_w * 0.32):
        u.rect((gx - 4, pl_y0 - 6, gx + 4, pl_y0 + 4), fill=(230, 186, 98, 255), outline=(96, 60, 20, 255), width=1)
    # 外金框与内髹漆
    u.rrect((pl_cx - pl_w / 2 - 5, pl_y0 - 3, pl_cx + pl_w / 2 + 5, pl_y1 + 3), 8, fill=(236, 194, 104, 255), outline=(96, 60, 20, 255), width=2.4)
    u.rrect((pl_cx - pl_w / 2, pl_y0 + 2, pl_cx + pl_w / 2, pl_y1 - 2), 6, fill=(184, 132, 52, 255), outline=(255, 232, 160, 230), width=2)
    u.rrect((pl_cx - pl_w / 2 + 7, pl_y0 + 7, pl_cx + pl_w / 2 - 7, pl_y1 - 7), 4, fill=(28, 38, 54, 255), outline=(246, 210, 124, 240), width=2)
    # 内部纯装饰：中心宝相花 + 两侧祥云卷纹（2026-12-30 换掉旧版弧线+圆点组合——实机像一排金眼睛）
    mid_y = (pl_y0 + pl_y1) / 2
    for k in range(8):
        ang_p = k * math.pi / 4
        px = pl_cx + math.cos(ang_p) * 12.5
        py = mid_y + math.sin(ang_p) * 8.5
        u.ellipse((px - 4.6, py - 3.2, px + 4.6, py + 3.2), fill=(208, 162, 76, 235))
    u.ellipse((pl_cx - 7.5, mid_y - 7.5, pl_cx + 7.5, mid_y + 7.5), fill=(250, 222, 146, 255), outline=(130, 88, 30, 220), width=1.4)
    u.ellipse((pl_cx - 2.8, mid_y - 2.8, pl_cx + 2.8, mid_y + 2.8), fill=(150, 98, 34, 255))
    u.poly([(pl_cx - 30, mid_y), (pl_cx - 24, mid_y - 5.5), (pl_cx - 18, mid_y), (pl_cx - 24, mid_y + 5.5)], fill=(214, 168, 80, 245))
    u.poly([(pl_cx + 30, mid_y), (pl_cx + 24, mid_y - 5.5), (pl_cx + 18, mid_y), (pl_cx + 24, mid_y + 5.5)], fill=(214, 168, 80, 245))
    for sgn in (-1, 1):
        for k in range(3):
            ox = pl_cx + sgn * (46 + k * 27)
            r = 8.0
            u.arc((ox - r, mid_y - r + 2, ox + r, mid_y + r + 2), 185 if sgn < 0 else -5, 345 if sgn < 0 else 155,
                  fill=(232, 188, 100, 228), width=2.0)
            u.arc((ox + sgn * 5 - r * 0.55, mid_y - 1 - r * 0.55, ox + sgn * 5 + r * 0.55, mid_y - 1 + r * 0.55),
                  210 if sgn < 0 else -30, 350 if sgn < 0 else 150, fill=(232, 188, 100, 205), width=1.8)
            u.line([(ox + sgn * 8, mid_y + 2), (ox + sgn * 20, mid_y + 2)], fill=(232, 188, 100, 215), width=2.0)

    # ================= 殿身正立面：朱红柱廊 + 金线格扇门 + 金漆额枋 =================
    # 侧次间格扇门墙（rows 16–19 的 # 墙格区域：cols 20–28 与 36–44）
    for side_l, side_r in ((20.0, 29.0), (35.0, 45.0)):
        # 整片朱漆底（一直铺到 row 22 底，配下碱石脚）
        u.rect((X(side_l), Y(15.95), X(side_r), Y(22.98)), fill=(138, 42, 34, 255))
        # 格扇心（步步锦金线棂格）rows 16.1–20.2
        u.rect((X(side_l + 0.12), Y(16.1), X(side_r - 0.12), Y(20.15)), fill=(104, 30, 26, 255))
        gx = side_l + 0.25
        while gx < side_r - 0.15:
            u.line(((X(gx), Y(16.12)), (X(gx), Y(20.15))), fill=(206, 156, 76, 220), width=1.5)
            gx += 0.24
        for yy in [16.2 + i * 0.25 for i in range(16)]:
            u.line(((X(side_l + 0.12), Y(yy)), (X(side_r - 0.12), Y(yy))), fill=(198, 148, 70, 190), width=1.2)
        # 裙板描金框 rows 20.2–21.2
        u.rect((X(side_l + 0.12), Y(20.2), X(side_r - 0.12), Y(21.35)), fill=(124, 34, 30, 255))
        for bx in range(int(side_l) + 0, int(side_r) - 1, 2):
            u.rrect((X(bx + 0.2), Y(20.34), X(bx + 1.8), Y(21.2)), 3, outline=(218, 168, 84, 210), width=1.4)
        # 上金漆额枋带（row 15.85–16.45）
        u.rect((X(side_l), Y(15.85), X(side_r), Y(16.42)), fill=(156, 48, 36, 255))
        u.line(((X(side_l), Y(15.92)), (X(side_r), Y(15.92))), fill=(240, 194, 104, 255), width=2)
        u.line(((X(side_l), Y(16.36)), (X(side_r), Y(16.36))), fill=(240, 194, 104, 255), width=2)
        for bx in range(int(side_l), int(side_r), 2):
            u.rect((X(bx + 0.3), Y(16.02), X(bx + 1.7), Y(16.26)), fill=(44, 96, 96, 255))

    # 朱红圆柱列（严格落在 cols 20–28 与 35–44 的 # 墙柱内，柱础在 row 21）
    col_xs = [20.65, 23.45, 26.25, 28.45, 36.55, 38.75, 41.55, 44.35]
    for ctx in col_xs:
        cxp = X(ctx)
        cw = 8.5
        # 柱身
        u.rect((cxp - cw, Y(16.4), cxp + cw, Y(21.5)), fill=(176, 50, 38, 255))
        u.rect((cxp - cw, Y(16.4), cxp - cw * 0.45, Y(21.5)), fill=(214, 82, 58, 255))
        u.rect((cxp + cw * 0.4, Y(16.4), cxp + cw, Y(21.5)), fill=(116, 28, 24, 255))
        # 柱头金箍与柱础白石鼓
        u.rect((cxp - cw - 1, Y(16.4), cxp + cw + 1, Y(16.52)), fill=(224, 176, 88, 255))
        u.ellipse((cxp - cw - 2, Y(21.36), cxp + cw + 2, Y(21.56)), fill=(226, 222, 206, 255), outline=(118, 116, 104, 255), width=1.5)
        u.rect((cxp - cw - 1.5, Y(21.45), cxp + cw + 1.5, Y(21.82)), fill=(196, 192, 178, 255))
        u.line(((cxp - cw, Y(21.5)), (cxp + cw, Y(21.5))), fill=(242, 238, 224, 220), width=2)
        u.ellipse((cxp - cw - 2, Y(21.72), cxp + cw + 2, Y(21.92)), fill=(168, 164, 150, 255), outline=(110, 108, 98, 255), width=1)

    # 下檐额枋横带与裙下朱墙/白石下碱（贯通侧间至 row 22 底）
    for side_l, side_r in ((20.0, 29.0), (35.0, 45.0)):
        u.rect((X(side_l), Y(21.02), X(side_r), Y(21.34)), fill=(168, 52, 38, 255))
        u.line(((X(side_l), Y(21.06)), (X(side_r), Y(21.06))), fill=(240, 192, 100, 255), width=2)
        u.line(((X(side_l), Y(21.30)), (X(side_r), Y(21.30))), fill=(240, 192, 100, 255), width=2)
        u.rect((X(side_l), Y(21.34), X(side_r), Y(22.62)), fill=(138, 42, 34, 255))
        u.rect((X(side_l), Y(22.62), X(side_r), Y(22.98)), fill=(190, 186, 172, 255))
        u.line(((X(side_l), Y(22.64)), (X(side_r), Y(22.64))), fill=(236, 232, 216, 210), width=2)
        for bx in range(int(side_l), int(side_r), 1):
            u.line(((X(bx), Y(22.62)), (X(bx), Y(22.98))), fill=(116, 114, 104, 150), width=1)

    # 内门门框（cols 30–34 × rows 21–22 门洞两侧朱漆门框 + 白石门框地枕，画在 col 29/35 墙格内）
    for col_side, inner_sign in ((29, 1), (35, -1)):
        x_left = col_side * S - LX
        # 门洞侧墙格（col 29 / col 35 rows 21–22）先填满朱漆与下碱，再压白石门框梃
        u.rect((x_left, Y(20.95), x_left + S, Y(22.62)), fill=(142, 44, 34, 255))
        u.rect((x_left, Y(22.62), x_left + S, Y(22.98)), fill=(190, 186, 172, 255))
        # 白石门框梃
        fx0 = x_left + (14 if inner_sign > 0 else 10)
        fx1 = fx0 + 24
        u.rect((fx0, Y(20.95), fx1, Y(22.98)), fill=(196, 192, 178, 255))
        u.line(((fx0 + 2, Y(21.0)), (fx0 + 2, Y(22.95))), fill=(240, 236, 220, 220), width=2)
        u.line(((fx1 - 2, Y(21.0)), (fx1 - 2, Y(22.95))), fill=(110, 108, 98, 200), width=2)
        # 门枕抱框交给运行时 drawGateFrame 的雕花方墩石柱与门梃统一表达，底图不再画孤立小白块（防像占位图标）。
    # 门洞上沿门额（画在 row 20 两侧墙格向中间? row 20 cols 29–35 可走不画；在 row 21 顶部门格只画门槛石由 gates 处理）

    down = u.finish()  # LW × LH 源 px
    full_layer = base_copy.copy()
    full_layer.alpha_composite(down, (LX, LY))
    out = Image.composite(full_layer, img, allow)
    img.paste(out, (0, 0))

    # 殿内前廊地面柔暗檐影（rows 16 顶 0.45 格，只画地面渐变不画实体物件）
    fl_sh = Image.new("RGBA", img.size, (0, 0, 0, 0))
    fd = ImageDraw.Draw(fl_sh)
    for i in range(18):
        a = int(72 * (1 - i / 18) ** 1.5)
        fd.line((29 * S, 16 * S + i, 36 * S - 1, 16 * S + i), fill=(28, 16, 14, a), width=1)
    img.alpha_composite(fl_sh)


# ------------------------------------------------------------------ 东西回廊廊檐与朱红柱意象（画在 # 墙格内/边，不挡 m 路）
def draw_gallery_colonnade(img: Image.Image, walls: set[tuple[int, int]]) -> None:
    layer = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer, "RGBA")
    # 西回廊贴 col 20 墙（内侧东缘），东回廊贴 col 44 墙（内侧西缘）
    for col, inward in ((20, 1), (44, -1)):
        for r in range(23, 61):
            if (col, r) not in walls:
                continue
            if 37 <= r <= 43:  # 月门附近留空让月门门洞干净
                continue
            x0 = col * S
            # 廊檐小青瓦窄条（画在本墙格内侧 20px）
            if inward > 0:
                ex0, ex1 = x0 + S - 21, x0 + S
            else:
                ex0, ex1 = x0, x0 + 21
            d.rectangle((ex0, r * S, ex1, (r + 1) * S - 1), fill=(44, 64, 70, 255))
            for gy in range(r * S + 4, (r + 1) * S, 8):
                d.line((ex0, gy, ex1, gy), fill=(22, 34, 40, 190), width=1)
            # 檐下阴影投到相邻 m 石板上（地面柔影，不是实体）
            sx0 = ex1 if inward > 0 else ex0 - 14
            for i in range(14):
                a = int(70 * (1 - i / 14))
                d.line((sx0 + i if inward > 0 else sx0 + 13 - i, r * S,
                        sx0 + i if inward > 0 else sx0 + 13 - i, (r + 1) * S - 1), fill=(18, 24, 28, a))
            # 每隔 3 行一根朱红廊柱（含柱础，画在墙格内缘）
            if r % 3 == 0 and 45 <= r <= 58 or (r % 3 == 0 and 24 <= r <= 36):
                cx = x0 + S - 12 if inward > 0 else x0 + 12
                cy = r * S + 36
                d.ellipse((cx - 7, cy - 4, cx + 7, cy + 5), fill=(198, 194, 180, 255), outline=(104, 102, 92, 220))
                d.rectangle((cx - 5, cy - 26, cx + 5, cy), fill=(182, 52, 40, 255))
                d.line((cx - 3, cy - 25, cx - 3, cy - 1), fill=(226, 96, 72, 200), width=2)
                d.rectangle((cx - 5, cy - 26, cx + 5, cy - 23), fill=(224, 178, 90, 255))
    img.alpha_composite(layer)


# ------------------------------------------------------------------ 月门 / 门洞白石门框与门槛
def draw_gate_thresholds(img: Image.Image, gates: dict, walls: set[tuple[int, int]]) -> None:
    gate_cells: set[tuple[int, int]] = set()
    for key, cells in gates.items():
        gate_cells.update(cells)
    for (c, r) in sorted(gate_cells):
        img.alpha_composite(threshold_stone_tile(c, r), (c * S, r * S))

    layer = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer, "RGBA")
    for key in ("moonWest", "moonEast"):
        cells = gates[key]
        cs = sorted({c for c, _ in cells})
        rs = sorted({r for _, r in cells})
        x_left, x_right = cs[0] * S, (cs[-1] + 1) * S
        y_top, y_bot = rs[0] * S, (rs[-1] + 1) * S
        # 月门外圈青砖/白石圆门框意象（不盖住门洞中心：只在两侧边界画白石门框竖梃与上框线）
        for xx in (x_left - 4, x_right - 2):
            d.rectangle((xx, y_top - 4, xx + 5, y_bot + 2), fill=rgba((214, 210, 196)))
            d.line((xx + 1, y_top, xx + 1, y_bot), fill=rgba((244, 240, 224), 220), width=2)
            d.line((xx + 4, y_top, xx + 4, y_bot), fill=rgba((110, 110, 100), 180), width=1)
        # 门洞两端白石门槛线
        d.line((x_left, y_top + 2, x_right, y_top + 2), fill=rgba((240, 236, 220), 210), width=2)
        d.line((x_left, y_bot - 3, x_right, y_bot - 3), fill=rgba((122, 120, 110), 170), width=2)
    # outerGate 与 yangxin / ciningDoor 门框石线（不遮可走中心）
    for key, axis in (("outerGate", "h"), ("ciningDoor", "h"), ("yangxin", "h")):
        cells = gates[key]
        cs = sorted({c for c, _ in cells})
        rs = sorted({r for _, r in cells})
        x0, x1 = cs[0] * S, (cs[-1] + 1) * S
        y0, y1 = rs[0] * S, (rs[-1] + 1) * S
        # 白石门枕门框柱（画在门两侧相邻 # 墙格内缘 10px）
        if (cs[0] - 1, rs[0]) in walls:
            d.rectangle((x0 - 12, y0 - 6, x0 - 1, y1 + 4), fill=rgba((204, 200, 186)))
            d.line((x0 - 10, y0, x0 - 10, y1), fill=rgba((244, 240, 224), 200), width=2)
        if (cs[-1] + 1, rs[0]) in walls:
            d.rectangle((x1, y0 - 6, x1 + 11, y1 + 4), fill=rgba((204, 200, 186)))
            d.line((x1 + 9, y0, x1 + 9, y1), fill=rgba((110, 108, 98), 160), width=1)
        d.line((x0, y0 + 3, x1, y0 + 3), fill=rgba((240, 236, 220), 180), width=2)
        d.line((x0, y1 - 3, x1, y1 - 3), fill=rgba((118, 116, 106), 160), width=2)
    # 正殿内门内框石线（cols 30–34 rows 21–22，门扇由 B 画在上方）
    ic = gates["inner"]
    x0, x1 = min(c for c, _ in ic) * S, (max(c for c, _ in ic) + 1) * S
    y0, y1 = min(r for _, r in ic) * S, (max(r for _, r in ic) + 1) * S
    # 门内前室柔和暗影（row 21 门扇后方暗殿进深，向下渐变到门槛亮石）
    shadow = Image.new("RGBA", img.size, (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow, "RGBA")
    row1_bot = (min(r for _, r in ic) + 1) * S
    for yy in range(y0, row1_bot):
        k = (yy - y0) / max(1, row1_bot - y0)
        a = int(178 * (1.0 - k * k))
        sd.line((x0, yy, x1, yy), fill=(22, 12, 10, a))
    # 两侧朱红描金门梃（画在门洞两侧边沿 12px，门扇铰链在 B 中与之对齐）
    for px in (x0 - 2, x1 - 11):
        sd.rectangle((px, y0 - 2, px + 12, y1), fill=rgba((128, 32, 28)))
        sd.rectangle((px + 2, y0 - 2, px + 4, y1), fill=rgba((210, 76, 54), 220))
        sd.line((px + 6, y0 - 2, px + 6, y1), fill=rgba((218, 178, 96), 220), width=1)
        sd.rectangle((px + 1, y1 - 8, px + 11, y1), fill=rgba((96, 74, 52)))
    # 下沿横向白石底槛（横贯门宽的一道磨光白石槛 + 顶面金线高光 + 内侧落影）
    sd.rectangle((x0 + 10, y1 - 10, x1 - 10, y1 + 1), fill=rgba((112, 108, 98)))
    sd.rectangle((x0 + 10, y1 - 10, x1 - 10, y1 - 3), fill=rgba((226, 222, 206)))
    sd.line((x0 + 12, y1 - 9, x1 - 12, y1 - 9), fill=rgba((250, 246, 232), 230), width=2)
    img.alpha_composite(layer)
    img.alpha_composite(shadow)


# ------------------------------------------------------------------ 主流程
def main() -> None:
    text = ROOM_TS.read_text()
    data = parse_room(text)
    rows: list[str] = data["rows"]
    terrain: list[str] = data["terrain"]
    props: list[dict] = data["props"]
    points = data["points"]
    zones = data["zones"]
    gates = data["gates"]
    assert len(rows) == ROWS and all(len(r) == COLS for r in rows)
    assert len(terrain) == ROWS and all(len(r) == COLS for r in terrain)

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    EVIDENCE.mkdir(parents=True, exist_ok=True)
    OPT_EVIDENCE.mkdir(parents=True, exist_ok=True)

    # 0) 立物源图只读校验 + 设计 w/h 与源图宽高比一致校验
    standee_files: dict[str, dict] = {}
    used_names = {p["name"] for p in props}
    for name in sorted(STANDEE_SOURCES):
        sp = standee_image(name)
        src_file = ROOT / STANDEE_SOURCES[name][0]
        standee_files[name] = {
            "file": str(src_file.relative_to(ROOT)), "width": sp.width, "height": sp.height,
            "bytes": src_file.stat().st_size,
            "key": STANDEE_KEY[name],
        }
    for p in props:
        name = p["name"]
        if name not in STANDEE_SOURCES:
            raise SystemExit(f"立物 name 不在契约 13 种内: {name}")
        sp = standee_image(name)
        ar_prop = p["w"] / p["h"]
        ar_src = sp.width / sp.height
        if abs(ar_prop - ar_src) / ar_src > 0.025:
            raise SystemExit(f"立物 {name}@{p['at']} 显示比例 {p['w']}x{p['h']} 与源图 {sp.size} 宽高比不符")

    # 1) 分类格
    walls: set[tuple[int, int]] = set()
    water: set[tuple[int, int]] = set()
    grass_cells: set[tuple[int, int]] = set()
    for r in range(ROWS):
        for c in range(COLS):
            ch = rows[r][c]
            t = terrain[r][c]
            if ch == "#":
                walls.add((c, r))
            elif t == "w":
                water.add((c, r))
                assert ch == "o", f"water cell must be o: {c},{r} {ch}"
            if t == "g":
                grass_cells.add((c, r))
            if ch == "#":
                assert t == "x", f"wall terrain must be x: {c},{r} {t}"

    img = Image.new("RGBA", (COLS * S, CANVAS_ROWS * S), rgba(P["stone_dark"]))
    d_bg = ImageDraw.Draw(img)
    d_bg.rectangle((0, ROWS * S, COLS * S, CANVAS_ROWS * S), fill=(58, 68, 72, 255))

    # 2) 地面逐格（m 廊下石板 / o 暖灰砖 / g 草土 / s 宫砖御路 / t 汉白玉台基 / ~ 内殿红毯 / d 门槛）
    for r in range(ROWS):
        for c in range(COLS):
            if (c, r) in walls or (c, r) in water:
                continue
            t = terrain[r][c]
            ch = rows[r][c]
            x, y = c * S, r * S
            seed = 2000 + r * 97 + c * 31
            if ch == "~":
                tile = red_carpet_tile(c, r)
            elif ch == "=" or t == "d":
                tile = threshold_stone_tile(c, r)
            elif t == "s":
                tile = road_tile(c, r)
            elif t == "t":
                tile = marble_tile(c, r)
            elif t == "m":
                tile = A.ground_tile("m", c, r, seed)
            elif t == "g":
                tile = A.ground_tile("g", c, r, seed)
            else:
                tile = A.ground_tile("o", c, r, seed)
            img.alpha_composite(tile, (x, y))

    # 3) 地面细节：中轴白石镶边、红毯金边、树池土面、极克制落瓣（不做 f 花径噪点）
    deco = Image.new("RGBA", img.size, (0, 0, 0, 0))
    dd = ImageDraw.Draw(deco, "RGBA")
    rng = rng_for(SEED, 1)
    for r in range(ROWS):
        for c in range(COLS):
            if (c, r) in walls or (c, r) in water:
                continue
            t = terrain[r][c]
            ch = rows[r][c]
            x, y = c * S, r * S
            # 中轴 s 御路只靠暖金宫砖本色与两侧暖灰 o 砖自然分界，不画通长白细线（避免跑道线感）
            if ch == "~":
                if c == 30:
                    dd.rectangle((x + 2, y, x + 5, y + S), fill=rgba((228, 184, 88), 210))
                if c == 34:
                    dd.rectangle((x + S - 6, y, x + S - 3, y + S), fill=rgba((228, 184, 88), 210))
            if ch == "o" and t != "w" and rng.random() < 0.35:
                # 立物根脚轻接触暗土点（少量）
                gx, gy = x + rng.randrange(10, 30), y + rng.randrange(14, 38)
                dd.ellipse((gx, gy, gx + 12, gy + 5), fill=rgba((90, 82, 68), 32))
            if t == "g":
                # 花圃土面细碎小草叶（极克制，主角交给真立物 peony/hosta）
                for _ in range(4):
                    bx, by = x + rng.randrange(6, S - 6), y + rng.randrange(8, S - 4)
                    dd.line((bx, by, bx + rng.randrange(-2, 3), by - rng.randrange(3, 7)), fill=rgba(P["grass_light"], 120), width=1)
    img.alpha_composite(deco)

    # 4) 水面（东西两莲池）与御桥桥面
    if water:
        wc0 = min(c for c, _ in water); wc1 = max(c for c, _ in water)
        wr0 = min(r for _, r in water); wr1 = max(r for _, r in water)
        x0, y0, x1, y1 = (wc0 - 3) * S, (wr0 - 3) * S, (wc1 + 4) * S, (wr1 + 4) * S
        sub = Image.new("RGBA", (x1 - x0, y1 - y0), (0, 0, 0, 0))
        A.draw_water_region(sub, water, S, origin=(-x0, -y0), seed=29)
        A.draw_bank_edges(sub, water, S, origin=(-x0, -y0), seed=29)
        img.alpha_composite(sub, (x0, y0))
    draw_imperial_bridge(img, terrain, water)
    draw_flowerbed_curbs(img, terrain)

    # 4b) 树下白石圆树池 + 立物接触影（立物本体只进 preview，不进底图块）
    for p in props:
        if p["name"] in ("tree-bloom", "tree-bare"):
            c, r = p["at"]
            cx, cy = (c + 0.5) * S, (r + 1) * S - 14
            # 树池白石圆牙边（若根格为 o 可画在根格内，半径≤20 源 px 不越格）
            if rows[r][c] in "#o":
                tlay = Image.new("RGBA", img.size, (0, 0, 0, 0))
                ImageDraw.Draw(tlay).ellipse((cx - 20, cy - 12, cx + 20, cy + 12), fill=rgba((126, 106, 78), 190),
                                             outline=rgba((218, 214, 198), 230), width=3)
                img.alpha_composite(tlay)

    # 5) 屋面/宫墙分工：先深黛配殿屋面群与天沟，再正殿金琉璃大屋顶，再朱墙黛帽内院墙
    # 北配殿深黛筒瓦屋面 8 块（左右对称：关于 x=32.5 格镜像）
    roof_specs: list[tuple[tuple[int, int, int, int], dict]] = [
        ((2, 1, 8, 7), {"seed_off": 1}),
        ((11, 1, 17, 7), {"seed_off": 2}),
        ((2, 10, 8, 16), {"seed_off": 3}),
        ((11, 10, 17, 16), {"seed_off": 4}),
        ((56, 1, 62, 7), {"seed_off": 5}),
        ((47, 1, 53, 7), {"seed_off": 6}),
        ((56, 10, 62, 16), {"seed_off": 7}),
        ((47, 10, 53, 16), {"seed_off": 8}),
        # 西配殿（带天井）与东配廊（竖向廊庑）
        ((1, 19, 18, 33), {"seed_off": 11}),
        ((46, 19, 50, 33), {"seed_off": 12}),
        # 西南/东南值房四合院（带天井，镜像对称）
        ((20, 62, 27, 72), {"seed_off": 13}),
        ((37, 62, 44, 72), {"seed_off": 14}),
        # 南北外圈围廊/倒座房深黛屋面
        ((0, 34, 6, 86), {"seed_off": 15}),
        ((61, 19, 63, 86), {"seed_off": 16}),
        ((7, 84, 28, 86), {"facing": "north", "seed_off": 17}),
        ((36, 84, 57, 86), {"facing": "north", "seed_off": 18}),
    ]
    roof_block_cells: set[tuple[int, int]] = set()
    for rect, _opts in roof_specs:
        for cc in range(rect[0], rect[2] + 1):
            for rr in range(rect[1], rect[3] + 1):
                assert (cc, rr) in walls, f"roof block cell {(cc, rr)} must be # wall"
                roof_block_cells.add((cc, rr))

    # 配殿屋面与外围廊先画（天沟稍后压缝）
    for rect, opts in roof_specs:
        draw_slate_roof_block(img, rect, **opts)

    # 天沟/火巷：北侧 rows 0–18 两翼剩余 # 格（不在配殿屋面块内）
    lane_cells = {
        (c, r) for (c, r) in walls
        if r <= 18 and (c <= 19 or c >= 45) and (c, r) not in roof_block_cells
    }
    draw_skywell_lanes(img, lane_cells, roof_block_cells, walls)

    # 正殿金琉璃重檐大屋顶（覆盖其屋面/立面 # 格，并向两侧天沟微挑飞檐）
    inner_gate_set = set(gates["inner"])
    draw_kunning_main_hall(img, walls, inner_gate_set)

    # 养心殿偏门门脸（row 17–18 cols 53–59 一带朱墙青帽门脸，内门格由 B 门扇补）
    yx_fac = {(c, r) for c in range(52, 60) for r in (17, 18) if (c, r) in walls}
    if yx_fac:
        draw_courtyard_walls(img, yx_fac, walls, set())

    # 其余所有 # 格 → 朱红宫墙 + 深黛青琉璃墙帽内院墙（包含月门两侧 2 格厚墙段）
    handled = roof_block_cells | lane_cells | yx_fac
    main_hall_cells = {(c, r) for (c, r) in walls if 20 <= c <= 44 and 2 <= r <= 22}
    handled |= main_hall_cells
    courtyard_walls = walls - handled
    draw_courtyard_walls(img, courtyard_walls, walls, set())

    # 前庭东西回廊廊檐与红柱（画在墙格内缘）
    draw_gallery_colonnade(img, walls)

    # 门槛石与月门白石门框（所有 = 门格）
    draw_gate_thresholds(img, gates, walls)

    # 4 尊石狮座底衬（干净石座方框地纹，画在本 o 格内，石狮与圆石座贴图由运行时 CiningLionVisual 绘制）
    lion_cells = {(c, r) for c, r in points.get("lions", [])}
    llay = Image.new("RGBA", img.size, (0, 0, 0, 0))
    dl = ImageDraw.Draw(llay)
    for (c, r) in sorted(lion_cells):
        cx, cy = (c + 0.5) * S, (r + 0.5) * S
        dl.rounded_rectangle((cx - 19, cy - 16, cx + 19, cy + 19), radius=4, fill=rgba((198, 194, 178), 210),
                             outline=rgba((146, 144, 130), 220), width=2)
        dl.rounded_rectangle((cx - 15, cy - 12, cx + 15, cy + 15), radius=3, outline=rgba((228, 224, 208), 190), width=1)
    img.alpha_composite(llay)
    for (c, r) in sorted(lion_cells):
        A.draw_contact_shadow(img, (c + 0.5) * S, (r + 0.5) * S + 3, 20, 9, alpha=70)

    # 立物接触影（画在底图根底位置；立物本体不进底图块）
    for p in props:
        c, r = p["at"]
        disp = standee_display_sprite(p["name"], p["w"], p["h"], p.get("flip", False))
        sw, sh = disp.size
        x_src = (c + 0.5) * S
        y_src = (r + 1) * S
        # 树/假山/盆栽按根底大小柔影；芦苇长在水里不画地面接触影
        if p["name"] != "reeds" and terrain[r][c] != "w":
            A.draw_contact_shadow(img, x_src, y_src - 4, min(sw * 0.36, 42), max(4.0, min(sw * 0.075, 10)), alpha=62)
            # 树下落瓣（少量，贴根格与相邻 o 格）
            if p["name"] == "tree-bloom":
                for _ in range(12):
                    px = x_src + rng.uniform(-sw * 0.3, sw * 0.3)
                    py = y_src + rng.uniform(-14, 10)
                    cc_i, rr_i = int(px // S), int(py // S)
                    if 0 <= cc_i < COLS and 0 <= rr_i < ROWS and rows[rr_i][cc_i] == "o" and terrain[rr_i][cc_i] == "g":
                        pet_l = Image.new("RGBA", img.size, (0, 0, 0, 0))
                        ImageDraw.Draw(pet_l).ellipse((px - 2.4, py - 1.4, px + 2.4, py + 1.4),
                                                      fill=rgba(rng.choice([P["blossom"], P["blossom_light"], P["blossom_white"]]), 190))
                        img.alpha_composite(pet_l)

    # 日光洗色（轻微暖金氛围，保持朱墙金瓦饱和度）
    img = A.draw_light_wash(img, alpha=11)

    # 7) 立物探针与运行时登记（探针必须全在 #/o；每个 o 都被水/立物探针/4 狮座覆盖）
    standees: list[dict] = []
    standee_warning: list[str] = []
    covered_by_standee: set[tuple[int, int]] = set()
    for prop in props:
        name = prop["name"]
        c, r = prop["at"]
        probes = compute_standee_probes(name, c, r, prop["w"], prop["h"], bool(prop.get("flip")))
        if not probes:
            standee_warning.append(f"standee {name}@{c},{r} has no probes")
        x_src = (c + 0.5) * S
        y_src = (r + 1) * S
        for pr in probes:
            pc, rr = pr["col"], pr["row"]
            ch = rows[rr][pc]
            if ch not in "#o":
                standee_warning.append(f"standee {name}@{c},{r} probe spills to walkable {pc},{rr}={ch}")
            covered_by_standee.add((pc, rr))
        standees.append({
            "name": name, "key": STANDEE_KEY[name],
            "x": int(round(x_src * 2)), "y": int(round(y_src * 2)),
            "w": prop["w"], "h": prop["h"],
            "col": c, "row": r,
            "flip": bool(prop.get("flip")),
            "probes": probes,
        })
    if standee_warning:
        print("[kunning] STANDEE PROBE PROBLEMS:")
        for w in standee_warning:
            print("   -", w)
        raise SystemExit(1)

    uncovered = []
    for r in range(ROWS):
        for c in range(COLS):
            if rows[r][c] == "o" and (c, r) not in water and (c, r) not in covered_by_standee and (c, r) not in lion_cells:
                uncovered.append((c, r))
    if uncovered:
        print("[kunning] uncovered o cells (airwall risk):", uncovered, "count", len(uncovered))
        raise SystemExit(1)

    # 8) 切块导出 20 块（16×18 格 = 768×864 源 px；不烘立物本体）
    full_rgb = img.convert("RGB")
    blocks = []
    for br in range(BLOCK_ROWS):
        for bc in range(BLOCK_COLS):
            idx = br * BLOCK_COLS + bc
            box = (bc * BLOCK_W * S, br * BLOCK_H * S, (bc + 1) * BLOCK_W * S, (br + 1) * BLOCK_H * S)
            block = full_rgb.crop(box)
            assert block.size == (BLOCK_W * S, BLOCK_H * S), block.size
            save_webp_atomic(block, OUT_DIR / f"terrain-{idx}.webp", quality=92, method=6)
            blocks.append({
                "index": idx, "key": f"img.map.ch01.kunning.terrain{idx}",
                "url": f"assets/img/map/ch01/kunning/terrain-{idx}.webp",
                "col": bc * BLOCK_W, "row": br * BLOCK_H, "cols": BLOCK_W, "rows": BLOCK_H,
                "w": BLOCK_W * 96, "h": BLOCK_H * 96,
            })

    # 9) overhead 墙格段（与底图同一批 # 墙格切，保持 KUNNING_MAP_OVERHEAD 接口兼容）
    overhead_runs: list[dict] = []
    active_overhead: dict[tuple[int, int, int], dict] = {}
    for r in range(ROWS):
        seen_keys: set[tuple[int, int, int]] = set()
        c = 0
        while c < COLS:
            if (c, r) not in walls:
                c += 1
                continue
            c0 = c
            while c < COLS and (c, r) in walls:
                c += 1
            c1 = c
            for block_start in range((c0 // BLOCK_W) * BLOCK_W, c1, BLOCK_W):
                bc0 = max(c0, block_start)
                bc1 = min(c1, block_start + BLOCK_W)
                if bc1 <= bc0:
                    continue
                block_index = (r // BLOCK_H) * BLOCK_COLS + (bc0 // BLOCK_W)
                run_key = (block_index, bc0, bc1)
                seen_keys.add(run_key)
                if run_key in active_overhead:
                    active_overhead[run_key]["sh"] += S
                    active_overhead[run_key]["h"] += S * 2
                    active_overhead[run_key]["rows"] += 1
                    active_overhead[run_key]["bottomY"] = (r + 1) * S * 2
                    continue
                block_col = (bc0 // BLOCK_W) * BLOCK_W
                block_row = (r // BLOCK_H) * BLOCK_H
                active_overhead[run_key] = {
                    "index": block_index,
                    "key": f"img.map.ch01.kunning.terrain{block_index}",
                    "sx": (bc0 - block_col) * S,
                    "sy": (r - block_row) * S,
                    "sw": (bc1 - bc0) * S,
                    "sh": S,
                    "x": bc0 * S * 2,
                    "y": r * S * 2,
                    "w": (bc1 - bc0) * S * 2,
                    "h": S * 2,
                    "col": bc0,
                    "row": r,
                    "cols": bc1 - bc0,
                    "rows": 1,
                    "bottomY": (r + 1) * S * 2,
                }
        for run_key in [k for k in active_overhead if k not in seen_keys]:
            overhead_runs.append(active_overhead.pop(run_key))
    overhead_runs.extend(active_overhead.values())
    overhead_runs.sort(key=lambda o: (o["row"], o["col"]))

    # 10) 水面矩形（两个连通池：西池 [27,39,31,50)、东池 [34,39,38,50)）
    water_rects = []
    for comp in biggest_components(water, min_size=1):
        min_c = min(c for c, _ in comp); max_c = max(c for c, _ in comp)
        min_r = min(r for _, r in comp); max_r = max(r for _, r in comp)
        water_rects.append([min_c, min_r, max_c + 1, max_r + 1])
    water_rects.sort()

    # 11) 生成 src/world/kunning-map.gen.ts（保留全部现有导出名）
    L: list[str] = []
    a = L.append
    a("/**")
    a(" * 坤宁宫宫苑运行时元数据 —— 由 `tools/compose-kunning-map.py` 生成，**不要手改**。")
    a(" *")
    a(" * 源数据来自 `src/map/rooms/ch01-kunning.ts`：KUNNING_ROOM_ASCII + KUNNING_TERRAIN +")
    a(" * KUNNING_PROPS / KUNNING_POINTS.lions / KUNNING_ZONES / KUNNING_GATES。")
    a(" * 坐标：`col/row` 零基格；`x/y/w/h` 为世界设计像素（96/格，与 RoomDef.tileSize 一致）。")
    a(" * 立物本体不进 terrain 底图块：运行时由 KunningGarden 按 `key`（cining 立物来自 ch01.cining 纹理）与 `w/h` 绘制。")
    a(" */")
    a("")
    a("export interface KunningMapBlock {")
    a("  readonly index: number;")
    a("  readonly key: string;")
    a("  readonly url: string;")
    a("  readonly col: number;")
    a("  readonly row: number;")
    a("  readonly cols: number;")
    a("  readonly rows: number;")
    a("  readonly w: number;")
    a("  readonly h: number;")
    a("}")
    a("")
    a("/** 立物不透明覆盖格（col/row 零基格，weight=该格被不透明像素覆盖的比例），供白雾三态与树冠遮挡半透明计算。 */")
    a("export interface KunningMapStandeeProbe {")
    a("  readonly col: number;")
    a("  readonly row: number;")
    a("  readonly weight: number;")
    a("}")
    a("")
    a("/** 立物（契约 13 种：慈宁宫复用立物 + 坤宁宫专属立物；废稿堆复用 edict-pile）：根底锚点世界 px 与显示尺寸 w/h。 */")
    a("export interface KunningMapStandee {")
    a("  readonly name: string;")
    a("  readonly key: string;")
    a("  readonly x: number;")
    a("  readonly y: number;")
    a("  readonly w: number;")
    a("  readonly h: number;")
    a("  readonly col: number;")
    a("  readonly row: number;")
    a("  readonly flip: boolean;")
    a("  readonly probes: readonly KunningMapStandeeProbe[];")
    a("}")
    a("")
    a("/** 高处屋檐/墙体段：`sx/sy/sw/sh` 是所属底图纹理的源像素矩形；`x/y/w/h` 是世界设计像素矩形；")
    a(" *  `bottomY` 是该墙行底缘（世界设计 y），运行时用 characterDepth 与立物/角色同表排序。 */")
    a("export interface KunningMapOverhead {")
    a("  readonly index: number;")
    a("  readonly key: string;")
    a("  readonly sx: number;")
    a("  readonly sy: number;")
    a("  readonly sw: number;")
    a("  readonly sh: number;")
    a("  readonly x: number;")
    a("  readonly y: number;")
    a("  readonly w: number;")
    a("  readonly h: number;")
    a("  readonly col: number;")
    a("  readonly row: number;")
    a("  readonly cols: number;")
    a("  readonly rows: number;")
    a("  readonly bottomY: number;")
    a("}")
    a("")
    a("export const KUNNING_MAP_BLOCKS: readonly KunningMapBlock[] = [")
    for b in blocks:
        a("  { " + ", ".join(f"{k}: {json.dumps(v)}" for k, v in b.items()) + " },")
    a("];")
    a("")
    a("export const KUNNING_MAP_OVERHEAD: readonly KunningMapOverhead[] = [")
    for o in overhead_runs:
        a("  { " + ", ".join(f"{k}: {json.dumps(v)}" for k, v in o.items()) + " },")
    a("];")
    a("")
    a("export const KUNNING_MAP_TILE = 96;")
    a("export const KUNNING_MAP_COLS = 64;")
    a("export const KUNNING_MAP_ROWS = 88;")
    a("")
    a("/** 水面连通块的外接格矩形 [c0,r0,c1,r1)（东/西两莲池水面波纹与锦鲤水域自动适配）。 */")
    a("export const KUNNING_MAP_WATER_RECTS: readonly (readonly [number, number, number, number])[] = [")
    for w in water_rects:
        a(f"  [{w[0]}, {w[1]}, {w[2]}, {w[3]}],")
    a("];")
    a("")
    a("/** 10 个分区（世界像素矩形 [x0,y0,x1,y1]）。 */")
    a("export const KUNNING_MAP_ZONES: readonly { readonly id: string; readonly title: string; readonly rect: readonly [number, number, number, number] }[] = [")
    for z in zones:
        c0, r0, c1, r1 = z["rect"]
        a(f"  {{ id: {json.dumps(z['id'], ensure_ascii=False)}, title: {json.dumps(z['title'], ensure_ascii=False)}, rect: [{c0 * 96}, {r0 * 96}, {(c1 + 1) * 96}, {(r1 + 1) * 96}] }},")
    a("];")
    a("")
    a("/** 立物清单（按根底 y 由 garden 用 characterDepth 与角色同表排序；探针只落在 # / o 格）。 */")
    a("export const KUNNING_MAP_STANDEES: readonly KunningMapStandee[] = [")
    for s in standees:
        probes_s = ", ".join(f"{{ col: {p['col']}, row: {p['row']}, weight: {p['weight']} }}" for p in s["probes"])
        a(f"  {{ name: {json.dumps(s['name'])}, key: {json.dumps(s['key'])}, x: {s['x']}, y: {s['y']}, w: {s['w']}, h: {s['h']}, "
          f"col: {s['col']}, row: {s['row']}, flip: {'true' if s['flip'] else 'false'}, probes: [{probes_s}] }},")
    a("];")
    a("")
    GEN_TS.write_text("\n".join(L) + "\n")

    # 12) 预览（≤3000px 长边；把真实立物源图按运行时显示尺寸与根底 y 深度顺序叠上供肉眼审阅）
    preview_src = full_rgb.convert("RGBA")
    for prop in sorted(props, key=lambda p: ((p["at"][1] + 1) * 96, p["at"][0])):
        disp = standee_display_sprite(prop["name"], prop["w"], prop["h"], prop.get("flip", False))
        sw, sh = disp.size
        c, r = prop["at"]
        x_src = (c + 0.5) * S
        y_src = (r + 1) * S
        preview_src.alpha_composite(disp, (int(round(x_src - sw / 2)), int(round(y_src - sh))))
    full = preview_src.crop((0, 0, COLS * S, ROWS * S)).convert("RGB")
    fw, fh = full.size
    scale = min(1.0, 2980.0 / max(fw, fh))
    full_small = full.resize((int(fw * scale), int(fh * scale)), Image.LANCZOS)
    full_small.save(EVIDENCE / "kunning-full.png")
    full_small.save(OPT_EVIDENCE / "map-full-after.png")

    def zoom(name: str, c0: int, r0: int, c1: int, r1: int, scale: float = 1.0):
        crop = full.crop((c0 * S, r0 * S, c1 * S, r1 * S))
        if scale != 1.0:
            crop = crop.resize((int(crop.width * scale), int(crop.height * scale)), Image.LANCZOS)
        crop.save(EVIDENCE / f"kunning-zoom-{name}.png")

    zoom("hall", 17, 0, 48, 29, 1.0)
    zoom("south", 4, 70, 61, 88, 1.0)
    zoom("forecourt", 18, 22, 47, 62, 1.0)
    zoom("west", 4, 32, 23, 74, 1.0)
    zoom("east", 42, 17, 64, 62, 1.0)
    zoom("pool", 22, 32, 43, 56, 1.5)

    # 13) manifest
    block_sizes = []
    for b in blocks:
        p = ROOT / "public" / b["url"]
        block_sizes.append({"index": b["index"], "file": b["url"], "bytes": p.stat().st_size,
                            "w": BLOCK_W * S, "h": BLOCK_H * S})
    walkable = sum(1 for r in range(ROWS) for c in range(COLS) if rows[r][c] in ".~P=")
    by_name: dict[str, int] = {}
    for p in props:
        by_name[p["name"]] = by_name.get(p["name"], 0) + 1
    manifest = {
        "tile": S, "cols": COLS, "rows": ROWS, "blockCols": BLOCK_COLS, "blockRows": BLOCK_ROWS,
        "blockTiles": [BLOCK_W, BLOCK_H], "blockSourcePx": [BLOCK_W * S, BLOCK_H * S],
        "blockDesignPx": [BLOCK_W * 96, BLOCK_H * 96],
        "blocks": block_sizes,
        "blocksTotalBytes": sum(b["bytes"] for b in block_sizes),
        "standees": standee_files,
        "standeeCount": len(standees),
        "standeeByName": by_name,
        "overheadRuns": len(overhead_runs),
        "waterRects": water_rects,
        "waterCells": len(water),
        "grassCells": len(grass_cells),
        "zones": [z["id"] for z in zones],
        "checks": {
            "asciiRows": len(rows), "walkableCells": walkable, "wallCells": len(walls), "waterCells": len(water),
            "oCells": sum(1 for r in range(ROWS) for c in range(COLS) if rows[r][c] == "o"),
            "standeeProbesOnWalkable": len(standee_warning),
            "uncoveredOCells": len(uncovered),
            "source": "src/map/rooms/ch01-kunning.ts",
        },
        "preview": {"full": "kunning-full.png", "optFull": ".evidence/kunning-opt/map-full-after.png",
                    "zoom": ["hall", "south", "forecourt", "west", "east", "pool"]},
    }
    (EVIDENCE / "map-manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2))
    print(f"[kunning] 20 blocks -> {OUT_DIR.relative_to(ROOT)} ({BLOCK_W * S}x{BLOCK_H * S} src px; total {manifest['blocksTotalBytes'] / 1024:.0f} KB)")
    print(f"[kunning] standees {len(standees)} ({len(covered_by_standee)} probe cells all on #/o) byName={json.dumps(by_name, ensure_ascii=False)}")
    print(f"[kunning] overhead {len(overhead_runs)} runs; water rects {water_rects}; grass cells {len(grass_cells)}; f cells {sum(t.count('f') for t in terrain)}")
    print(f"[kunning] walkable(open canonical) {walkable}; walls {len(walls)}; gen -> {GEN_TS.relative_to(ROOT)}; preview -> {(OPT_EVIDENCE / 'map-full-after.png').relative_to(ROOT)}")


if __name__ == "__main__":
    main()
