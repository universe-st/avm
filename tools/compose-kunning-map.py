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
ROOM_TS = Path(os.environ.get("KUNNING_COMPOSE_ROOM_TS") or ROOT / "src" / "map" / "rooms" / "ch01-kunning.ts")
PUBLIC_DIR = ROOT / "public"
OUT_DIR = PUBLIC_DIR / "assets" / "img" / "map" / "ch01" / "kunning"
STANDEE_DIR = OUT_DIR / "standees"
EVIDENCE = ROOT / ".evidence" / "kunning-map"
OPT_EVIDENCE = ROOT / ".evidence" / "kunning-fix" / "map-art"
GEN_TS = ROOT / "src" / "world" / "kunning-map.gen.ts"

# 沙盒重定向（并行开发 / 试验用，2026-12-31 美术评审轮引入）：
#   KUNNING_COMPOSE_SANDBOX=<绝对目录>  → 20 块底图 / gen.ts / 预览 / manifest 全部写到该目录，
#   public/ 与 src/world/kunning-map.gen.ts 一个字节都不碰（立物源图仍从仓库只读）。
#   KUNNING_COMPOSE_ROOM_TS=<房间 ts 副本>  → 改读另一份房间数据（立物尺寸/新增立物的离线迭代用）。
# 两者都不设时行为与 2026-12-30 完全一致。
_SANDBOX = os.environ.get("KUNNING_COMPOSE_SANDBOX")
if _SANDBOX:
    _SB = Path(_SANDBOX).resolve()
    OUT_DIR = _SB / "assets"
    STANDEE_DIR = OUT_DIR / "standees"
    EVIDENCE = _SB / "evidence"
    OPT_EVIDENCE = _SB / "evidence"
    GEN_TS = _SB / "kunning-map.gen.ts"


def _rel(path: Path) -> str:
    """打印用路径：沙盒目录在仓库外时 relative_to 会抛错，退回绝对路径。"""
    try:
        return str(path.relative_to(ROOT))
    except ValueError:
        return str(path)


try:
    import kunning_ground as GROUND  # noqa: E402  分区地面 / 水面 / 全局投影（见 tools/kunning_ground.py）
except ImportError:  # pragma: no cover - 模块缺席时退回 2026-12-30 原画法
    GROUND = None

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
    # 2026-12-31 绿篱返工：坤宁宫专属正俯视绿篱（2×1 格，源图 384×192）；慈宁宫 hedge-h.webp 一个字节不动。
    "hedge": ("public/assets/img/map/ch01/kunning/standees/hedge.webp", "img.map.ch01.kunning.standee.hedge"),
    "lantern": ("public/assets/img/map/ch01/cining/standees/lantern.webp", "img.map.ch01.cining.standee.lantern"),
    "tree-bloom": ("public/assets/img/map/ch01/cining/standees/tree-bloom.webp", "img.map.ch01.cining.standee.treeBloom"),
    "tree-bare": ("public/assets/img/map/ch01/cining/standees/tree-bare.webp", "img.map.ch01.cining.standee.treeBare"),
    "reeds": ("public/assets/img/map/ch01/cining/standees/reeds.webp", "img.map.ch01.cining.standee.reeds"),
    "peony": ("public/assets/img/map/ch01/cining/standees/peony-main.webp", "img.map.ch01.cining.standee.peonyMain"),
    "peony-white": ("public/assets/img/map/ch01/cining/standees/peony-white.webp", "img.map.ch01.cining.standee.peonyWhite"),
    # 2027-01-01 两宫补景轮：粉牡丹副丛（慈宁宫已有源图 62×53；设计 124×106 = 2× 显示尺寸）。
    "peony-pink": ("public/assets/img/map/ch01/cining/standees/peony-pink.webp", "img.map.ch01.cining.standee.peonyPink"),
    "hosta": ("public/assets/img/map/ch01/cining/standees/hosta.webp", "img.map.ch01.cining.standee.hosta"),
    "flowerpot": ("public/assets/img/map/ch01/kunning/standees/flowerpot.webp", "img.map.ch01.kunning.standee.flowerpot"),
    "censer": ("public/assets/img/map/ch01/kunning/standees/censer.webp", "img.map.ch01.kunning.standee.censer"),
    "crane": ("public/assets/img/map/ch01/kunning/standees/crane.webp", "img.map.ch01.kunning.standee.crane"),
    "edict-pile": ("public/assets/img/map/ch01/kunning/standees/edict-pile.webp", "img.map.ch01.kunning.standee.edictPile"),
    # 2026-12-31 批次 C 新增（游戏素材大师 Seedream 5.5 原生 Alpha；源图 = 2× 设计显示尺寸）
    "stone-bench": ("public/assets/img/map/ch01/kunning/standees/stone-bench.webp", "img.map.ch01.kunning.standee.stoneBench"),
    "well": ("public/assets/img/map/ch01/kunning/standees/well.webp", "img.map.ch01.kunning.standee.well"),
    # 2027-01-01 两宫补景轮第二阶段（art 子代理新美术，落盘于 cining/standees；源图 = 2× 设计尺寸）
    "flower-cluster-pink": ("public/assets/img/map/ch01/cining/standees/flower-cluster-pink.webp", "img.map.ch01.cining.standee.flowerClusterPink"),
    "flower-cluster-iris": ("public/assets/img/map/ch01/cining/standees/flower-cluster-iris.webp", "img.map.ch01.cining.standee.flowerClusterIris"),
    "stone-table": ("public/assets/img/map/ch01/cining/standees/stone-table.webp", "img.map.ch01.cining.standee.stoneTable"),
    "bronze-vat": ("public/assets/img/map/ch01/cining/standees/bronze-vat.webp", "img.map.ch01.cining.standee.bronzeVat"),
    "stone-spire": ("public/assets/img/map/ch01/cining/standees/stone-spire.webp", "img.map.ch01.cining.standee.stoneSpire"),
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


def compute_standee_probes(name: str, c: int, r: int, w: int, h: int, flip: bool = False, dx_src: float = 0.0) -> list[dict]:
    """树冠 alpha 覆盖探针（仅供树的白雾三态显隐与 ciningTreeOccludesActor 遮挡半透明，不参与碰撞）。

    根底锚点 = `at` 格底边中心：x_src=(c+0.5)*S、y_src=(r+1)*S；`standee_display_sprite` 尺寸为 (w/2, h/2)。
    非树立物运行时 `probes` 改用 `compute_base_probes` 的接地底座探针。
    """
    disp = standee_display_sprite(name, w, h, flip)
    alpha_src = disp.getchannel("A")
    sw, sh = alpha_src.size
    x_src = (c + 0.5) * S + dx_src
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


# 接地底座盒参数：name -> (底座宽占显示宽比例, 底座高占显示高比例（自贴图底边起算）, 最多连续探针格数)
# 设计原则：
# - 树冠 / 高枝 / 花瓣尖 / 花缸枝叶完全不进碰撞底座盒；树只量树干底部（宽 0.12，最多 1 格）。
# - 底座盒高度控制在 < 1 格源像素（S-1=47 源 px）内，保证底座盒垂直方向只落在锚格所在行 r 内。
# - 花缸/灯笼/纸堆/香炉/铜鹤/树等根底紧凑立物严格 1 格（底座中心格）；假山/绿篱矮宽底座最多连续 2 格。
# - 2026-12-31 批次 C：石凳（宽 2 格但两腿骑在锚格左右格界上，底座只锁锚格 1 格）/ 八角井栏（井台贴地）同样严格 1 格；
#   香炉/瑞鹤/花缸缩到不超过主角后比例不变，底座盒随之等比缩小（实心度见 manifest.baseProbeAudit）。
BASE_PROBE_SPEC: dict[str, tuple[float, float, int]] = {
    "flowerpot": (0.42, 0.26, 1),
    "rockery": (0.60, 0.20, 2),
    "edict-pile": (0.78, 0.55, 1),
    "lantern": (0.50, 0.28, 1),
    "censer": (0.60, 0.22, 1),
    "crane": (0.70, 0.18, 1),
    "hedge": (0.85, 0.32, 2),
    "peony": (0.60, 0.28, 1),
    "peony-white": (0.60, 0.28, 1),
    "peony-pink": (0.60, 0.28, 1),
    "hosta": (0.60, 0.28, 1),
    "tree-bloom": (0.12, 0.14, 1),
    "tree-bare": (0.12, 0.15, 1),
    "reeds": (0.50, 0.25, 1),
    "stone-bench": (0.80, 0.45, 1),
    "well": (0.90, 0.40, 1),
    # 2027-01-01 两宫补景轮第二阶段：低矮花丛（0.60/0.28/1）、石桌（0.70/0.30/1）、铜缸（0.70/0.40/1）、石笋（0.60/0.20/1）。
    "flower-cluster-pink": (0.60, 0.28, 1),
    "flower-cluster-iris": (0.60, 0.28, 1),
    "stone-table": (0.70, 0.30, 1),
    "bronze-vat": (0.70, 0.40, 1),
    "stone-spire": (0.60, 0.20, 1),
}

# 立物底座探针绝不写入的地表码（墙/屋面 x、回廊 m、御路 s、御桥 b、门槛 d）
BASE_PROBE_FORBID_TERRAIN = {"x", "m", "s", "b", "d"}


def build_base_probe_context(data: dict, orig_rows: list[str] | None = None) -> dict:
    """预计算底座探针筛选上下文（巡逻格、宝箱保护格、狮座邻格、既有通道保护格）。

    `orig_rows` 传清理前原始 HEAD ASCII，用于区分「原本就可走的 `.` 路」与「原本就是 `o` 的立物底座」。
    """
    ts = ROOM_TS.read_text(encoding="utf-8")
    rows: list[str] = orig_rows if orig_rows is not None else data["rows"]
    terrain: list[str] = data["terrain"]
    patrol_cells: set[tuple[int, int]] = set()
    patrol_block = ts[ts.index("export const KUNNING_PATROLS"):ts.index("export interface KunningStoryGuard")]
    for pm in re.finditer(r"id:\s*'([^']+)'[\s\S]*?path:\s*(\[[^\]]*\](?:\s*,\s*\[[^\]]*\])*)\]", patrol_block):
        path = [(int(a), int(b)) for a, b in re.findall(r"\[\s*(\d+)\s*,\s*(\d+)\s*\]", pm.group(2))]
        for i, (c, r) in enumerate(path):
            patrol_cells.add((c, r))
            if i == 0:
                continue
            pc, pr = path[i - 1]
            dc = (1 if c > pc else -1) if c != pc else 0
            dr = (1 if r > pr else -1) if r != pr else 0
            cc, rr = pc, pr
            while (cc, rr) != (c, r):
                cc += dc
                rr += dr
                patrol_cells.add((cc, rr))
    chests: list[tuple[int, int]] = []
    for m in re.finditer(r"id:\s*'ch01\.kunning\.\d+'\s*,\s*at:\s*\[\s*(\d+)\s*,\s*(\d+)\s*\]", ts):
        chests.append((int(m.group(1)), int(m.group(2))))
    lions = {tuple(x) for x in data["points"].get("lions", [])}
    lion_nbrs = {(lc + dc, lr + dr) for (lc, lr) in lions for dc, dr in ((1, 0), (-1, 0), (0, 1), (0, -1))}
    # 旧版已开放格子与关键契约站位：绝不因立物底座盒新压成 o
    freed = {
        (50, 43), (51, 43), (47, 40), (48, 40), (49, 54), (50, 54), (55, 54), (56, 54), (59, 47), (60, 47),
        (23, 80), (23, 81), (22, 82), (23, 82), (24, 82),
    }
    key_points = {tuple(v) for k, v in data["points"].items() if isinstance(v, list) and len(v) == 2 and k != "eavesdropWall"}
    paper_stand = {(55, 47), (47, 41), (51, 45), (59, 49), (50, 56), (55, 56), (56, 47)}
    eavesdrop_floor = {(c, r) for r in range(49, 54) for c in range(15, 19)}
    protected_new_o: set[tuple[int, int]] = (
        set(patrol_cells) | set(freed) | set(lion_nbrs) | set(key_points) | set(paper_stand) | set(eavesdrop_floor)
    )
    for (cc, rr) in chests:
        protected_new_o.add((cc, rr))
        for dc, dr in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            nc, nr = cc + dc, rr + dr
            if 0 <= nc < COLS and 0 <= nr < ROWS and rows[nr][nc] in ".~P":
                protected_new_o.add((nc, nr))
    return {
        "patrol_cells": patrol_cells,
        "lions": lions,
        "lion_nbrs": lion_nbrs,
        "protected_new_o": protected_new_o,
        "orig_rows": rows,
    }


def prop_anchor_x_src(prop: dict) -> float:
    """立物根底 x（源 px）= 锚格中心 + `offsetX`（设计 px → 源 px）。

    `offsetX` 只挪贴图与底座盒，不改锚格、不改 ASCII `o`（2026-12-31 绿篱返工：贴图居中到 2 格底座的中线）。
    """
    return (prop["at"][0] + 0.5) * S + float(prop.get("offsetX", 0)) / 2.0


def compute_base_probes(
    prop: dict,
    data: dict,
    ctx: dict | None = None,
) -> tuple[list[dict], list[dict]]:
    """按接地底座盒计算立物碰撞探针格。

    规则（与契约一致）：
    - 底座盒：宽 = 显示宽 * w_ratio，高 = 显示高 * h_ratio，底缘贴立物根底 y_src（留 0.5 源 px 避免跨整数格界）。
    - 格与底座盒交集面积占该格面积 ≥ 22%，或该格为底座盒中心所在格，才候选；
    - 盒内实心像素按 alpha ≥ 128 统计，boxSolidFrac = 实心像素 / 盒内像素；
    - 非中心候选格若整格实心占比 < 12% 且无相邻同立物候选格，剔除；
    - 过滤墙 `#`/门 `=`、禁入地表（x/m/s/b/d）、狮座 4 邻格，以及原本可走且受保护的主路格（绝不把可站主路压成 o）；
    - 取前 max_cells 个且保持正交连续。
    返回 (选中探针列表[{col,row,weight,interFrac,boxSolid,isCenter}], 原始候选列表)。
    """
    import numpy as _np
    name = prop["name"]
    wr, hr, max_cells = BASE_PROBE_SPEC[name]
    c, r = prop["at"]
    rows, terrain = data["rows"], data["terrain"]
    if ctx is None:
        ctx = build_base_probe_context(data)
    disp = standee_display_sprite(name, prop["w"], prop["h"], bool(prop.get("flip")))
    am = _np.array(disp.getchannel("A"))
    sh, sw = am.shape
    x_src = prop_anchor_x_src(prop)
    y_src = (r + 1) * S
    left, top = x_src - sw / 2, y_src - sh
    bw, bh = prop["w"] * wr / 2.0, prop["h"] * hr / 2.0
    bx0, bx1 = x_src - bw / 2.0, x_src + bw / 2.0
    by0, by1 = y_src - bh, y_src - 0.5
    center_col = int(math.floor((bx0 + bx1) * 0.5 / S))
    center_row = int(math.floor((by0 + by1) * 0.5 / S))

    raw: list[dict] = []
    for rr in range(max(0, int(math.floor(by0 / S))), min(ROWS - 1, int(math.floor(by1 / S))) + 1):
        for cc in range(max(0, int(math.floor(bx0 / S))), min(COLS - 1, int(math.floor(bx1 / S))) + 1):
            ix0, ix1 = max(cc * S, bx0), min((cc + 1) * S, bx1)
            iy0, iy1 = max(rr * S, by0), min((rr + 1) * S, by1)
            if ix1 <= ix0 or iy1 <= iy0:
                continue
            inter_area = (ix1 - ix0) * (iy1 - iy0)
            inter_frac = inter_area / float(S * S)
            lx0 = max(0, int(math.ceil(ix0 - left - 1e-6)))
            lx1 = min(sw, int(math.ceil(ix1 - left - 1e-6)))
            ly0 = max(0, int(math.ceil(iy0 - top - 1e-6)))
            ly1 = min(sh, int(math.ceil(iy1 - top - 1e-6)))
            sub = am[ly0:ly1, lx0:lx1]
            if sub.size == 0:
                continue
            solid = int((sub >= 128).sum())
            box_solid = solid / float(sub.size)
            # 整格实体像素比例按盒在格内面积折算
            solid_frac_tile = (box_solid * inter_area) / float(S * S)
            is_center = (cc == center_col and rr == center_row)
            if not (inter_frac >= 0.22 or is_center):
                continue
            raw.append({
                "col": cc, "row": rr,
                "interFrac": inter_frac, "boxSolid": box_solid,
                "solidFracTile": solid_frac_tile, "isCenter": is_center,
            })

    orig_rows = ctx.get("orig_rows", rows)

    def cell_allowed(cell: dict) -> bool:
        cc, rr = cell["col"], cell["row"]
        if not (0 <= cc < COLS and 0 <= rr < ROWS):
            return False
        t = terrain[rr][cc]
        ch = rows[rr][cc]
        if t in BASE_PROBE_FORBID_TERRAIN or ch in "#=":
            return False
        if (cc, rr) in ctx["lion_nbrs"]:
            return False
        # 非水非花圃的底座探针若落在「原本就是可走路面」的保护格（巡逻/宝箱邻格/契约点等）上则跳过；
        # 原本即为 o 的立物底座格允许保留 o（不算新增空气墙）。
        if t not in ("w", "g") and orig_rows[rr][cc] in ".~P" and (cc, rr) in ctx["protected_new_o"]:
            return False
        return True

    # 先剔除孤立低覆盖假探针（在原始底座盒候选域内判断“周围有无其它同立物候选”）
    non_isolated: list[dict] = []
    for cell in raw:
        if not cell["isCenter"] and cell["solidFracTile"] < 0.12:
            has_peer = any(
                other is not cell
                and abs(other["col"] - cell["col"]) + abs(other["row"] - cell["row"]) == 1
                for other in raw
            )
            if not has_peer:
                continue
        non_isolated.append(cell)

    cands = [cell for cell in non_isolated if cell_allowed(cell)]
    cands.sort(key=lambda x: (not x["isCenter"], -x["interFrac"] * (0.5 + x["boxSolid"]), x["col"]))
    chosen: list[dict] = []
    for cell in cands:
        if len(chosen) >= max_cells:
            break
        if chosen:
            adjacent = any(
                abs(prev["col"] - cell["col"]) + abs(prev["row"] - cell["row"]) == 1
                for prev in chosen
            )
            if not adjacent:
                continue
        chosen.append(cell)
    out = [
        {
            "col": x["col"], "row": x["row"],
            "weight": round(min(1.0, max(0.01, x["boxSolid"])), 3),
            "interFrac": round(x["interFrac"], 4),
            "boxSolid": round(x["boxSolid"], 4),
            "isCenter": bool(x["isCenter"]),
        }
        for x in chosen
    ]
    raw_s = [
        {"col": x["col"], "row": x["row"], "interFrac": round(x["interFrac"], 4),
         "boxSolid": round(x["boxSolid"], 4), "isCenter": bool(x["isCenter"])}
        for x in cands
    ]
    return out, raw_s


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
        mo = re.search(r"offsetX:\s*(-?\d+)", obj)
        if mn and ma and mw and mh:
            props.append({
                "name": mn.group(1),
                "at": [int(ma.group(1)), int(ma.group(2))],
                "w": int(mw.group(1)), "h": int(mh.group(1)),
                "flip": bool(mf and mf.group(1) == "true"),
                "offsetX": int(mo.group(1)) if mo else 0,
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
        draw_fn(ImageDraw.Draw(layer, "RGBA"), px0 - self.ox, py0 - self.oy)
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

    def poly(self, pts, fill=None, outline=None, width=1):
        s = self.ss
        pp = [(int(round(x * s)), int(round(y * s))) for x, y in pts]
        xs = [q[0] for q in pp]; ys = [q[1] for q in pp]
        w = max(1, int(round(width * s)))

        def fn(d, ox, oy):
            qp = [(x - ox, y - oy) for x, y in pp]
            if fill is not None:
                d.polygon(qp, fill=fill)
            if outline is not None:
                d.line(qp + [qp[0]], fill=outline, width=w)
        self._run((min(xs), min(ys), max(xs), max(ys)), fn, 6 + w)

    def arc(self, box, start, end, fill, width=1):
        b = self._box_px(box)
        w = max(1, int(round(width * self.ss)))
        self._run(b, lambda d, ox, oy: d.arc((b[0] - ox, b[1] - oy, b[2] - ox, b[3] - oy), start, end, fill=fill, width=w), 6 + w)

    def point(self, xy, fill):
        x, y = xy
        s = self.ss
        px, py = int(round(x * s)), int(round(y * s))
        self._run((px, py, px + 1, py + 1), lambda d, ox, oy: d.point((px - ox, py - oy), fill=fill), 2)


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
        draw_fn(ImageDraw.Draw(layer, "RGBA"), px0, py0)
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
    """宫砖御路 s：与两侧 o 同尺度（16×24 源 px 砖）的温润浅色细墁条石，降饱和暖灰玉色，不做大黄跑道。"""
    W = S * 2  # 96（2× 超采样），砖 bw=32, bh=48 与 cining_art._old_tile 完全同尺度
    im = Image.new("RGBA", (W, W), (118, 108, 92, 255))
    d = ImageDraw.Draw(im, "RGBA")
    rng = rng_for(SEED, 101, c, r)
    bw, bh = 32, 48
    pal = [(176, 162, 134), (170, 156, 128), (182, 168, 140), (166, 152, 126), (174, 160, 134)]
    for k in range(2):
        gy = r * 2 + k
        oy = k * bh
        off = 16 if gy % 2 else 0
        start = ((c * W - off) // bw) * bw + off - bw
        for bx in range(start, c * W + W + bw, bw):
            brng = rng_for(SEED, 108, gy, (bx - off) // bw)
            col = jitter3(brng.choice(pal), brng, 4)
            lx = bx - c * W
            d.rounded_rectangle((lx + 1, oy + 1, lx + bw - 2, oy + bh - 2), radius=3, fill=col + (255,))
            d.line((lx + 3, oy + 2, lx + bw - 4, oy + 2), fill=(224, 214, 190, 90), width=2)
            d.line((lx + 2, oy + bh - 3, lx + bw - 3, oy + bh - 3), fill=(98, 88, 72, 110), width=2)
    return im.resize((S, S), Image.LANCZOS)


def kunning_gallery_tile(c: int, r: int) -> Image.Image:
    """前庭东西回廊 m：横向顺砌青石板地面（与 o 砖缝尺度协调），去掉竖向木地板长条感。"""
    W = S * 2
    im = Image.new("RGBA", (W, W), (62, 74, 78, 255))
    d = ImageDraw.Draw(im, "RGBA")
    bw, bh = 48, 32  # 3 皮横向石板，24×16 源 px，错缝顺砌
    pal = [(116, 130, 134), (110, 124, 128), (121, 134, 138), (106, 120, 125), (114, 127, 132)]
    for k in range(3):
        gy = r * 3 + k
        oy = k * bh
        off = 24 if (gy % 2) else 0
        start = ((c * W - off) // bw) * bw + off - bw
        for bx in range(start, c * W + W + bw, bw):
            brng = rng_for(SEED, 119, gy, (bx - off) // bw)
            col = jitter3(brng.choice(pal), brng, 4)
            lx = bx - c * W
            d.rounded_rectangle((lx + 1, oy + 1, lx + bw - 2, oy + bh - 2), radius=3, fill=col + (255,))
            d.line((lx + 3, oy + 2, lx + bw - 4, oy + 2), fill=(172, 188, 192, 70), width=2)
            d.line((lx + 2, oy + bh - 3, lx + bw - 3, oy + bh - 3), fill=(46, 58, 62, 130), width=2)
    return im.resize((S, S), Image.LANCZOS)


def draw_imperial_way_curbs(img: Image.Image, terrain: list[str], gate_cells: set[tuple[int, int]]) -> None:
    """御路 s 两侧连续白石牙石边线：只画在 s 与非 s（非门洞 d/=）交界处，宽 5 源 px，有顶面高光与侧立面，不留跑道粗黄条。"""
    lay = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(lay, "RGBA")
    cw = 5
    for r in range(ROWS):
        for c in range(COLS):
            if terrain[r][c] != "s" or (c, r) in gate_cells:
                continue
            x, y = c * S, r * S
            # 左邻非 s 且非门格 → 在 s 本格内侧画左边线
            if not (0 <= c - 1 < COLS and terrain[r][c - 1] == "s") and (c - 1, r) not in gate_cells:
                d.rectangle((x, y, x + cw - 1, y + S - 1), fill=rgba((188, 185, 170)))
                d.rectangle((x + 1, y, x + cw - 2, y + S - 1), fill=rgba((214, 210, 196)))
                d.line((x + 1, y, x + 1, y + S), fill=rgba((246, 243, 230), 220), width=1)
                d.line((x + cw - 1, y, x + cw - 1, y + S), fill=rgba((112, 110, 100), 170), width=1)
            if not (0 <= c + 1 < COLS and terrain[r][c + 1] == "s") and (c + 1, r) not in gate_cells:
                d.rectangle((x + S - cw, y, x + S - 1, y + S - 1), fill=rgba((188, 185, 170)))
                d.rectangle((x + S - cw + 1, y, x + S - 2, y + S - 1), fill=rgba((214, 210, 196)))
                d.line((x + S - cw + 1, y, x + S - cw + 1, y + S), fill=rgba((246, 243, 230), 220), width=1)
                d.line((x + S - 1, y, x + S - 1, y + S), fill=rgba((112, 110, 100), 170), width=1)
            if not (0 <= r - 1 < ROWS and terrain[r - 1][c] == "s") and (c, r - 1) not in gate_cells:
                d.rectangle((x, y, x + S - 1, y + cw - 1), fill=rgba((194, 191, 176)))
                d.rectangle((x, y + 1, x + S - 1, y + cw - 2), fill=rgba((220, 216, 202)))
                d.line((x, y + 1, x + S, y + 1), fill=rgba((248, 245, 232), 220), width=1)
                d.line((x, y + cw - 1, x + S, y + cw - 1), fill=rgba((112, 110, 100), 160), width=1)
            if not (0 <= r + 1 < ROWS and terrain[r + 1][c] == "s") and (c, r + 1) not in gate_cells:
                d.rectangle((x, y + S - cw, x + S - 1, y + S - 1), fill=rgba((188, 185, 170)))
                d.rectangle((x, y + S - cw, x + S - 1, y + S - 2), fill=rgba((214, 210, 196)))
                d.line((x, y + S - cw, x + S, y + S - cw), fill=rgba((248, 245, 232), 200), width=1)
    img.alpha_composite(lay)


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


def portico_floor_tile(c: int, r: int) -> Image.Image:
    """正殿前廊两侧铺地：横向宽石板（24×12 源 px 大板水平通缝），温润暖灰石色，与台基石材自然衔接。"""
    W = S * 2
    im = Image.new("RGBA", (W, W), (124, 118, 108, 255))
    rng = rng_for(SEED, 155, c, r)
    pal = [(166, 158, 142), (160, 152, 136), (172, 164, 148), (162, 154, 138)]
    d = LayerCanvas(im, scale=float(2))
    for k in range(4):
        gy = r * 4 + k
        oy = k * 24
        off = 48 if (gy % 2) else 0
        start = ((c * W - off) // 96) * 96 + off - 96
        for bx in range(start, c * W + W + 96, 96):
            brng = rng_for(SEED, 156, gy, (bx - off) // 96)
            col = brng.choice(pal)
            lx = (bx - c * W) // 2
            d.rect((lx + 0.6, oy / 2 + 0.6, lx + 48 - 0.6, oy / 2 + 12 - 0.6), fill=rgba(col))
            d.line([(lx + 1, oy / 2 + 1), (lx + 47, oy / 2 + 1)], fill=(206, 198, 182, 70), width=0.6)
    return im.resize((S, S), Image.LANCZOS)


def red_carpet_tile(c: int, r: int) -> Image.Image:
    """正殿内殿/前廊红毯 ~：柔和深朱红绒面，去掉密集菱格线（消除棉被/车库门误读）。"""
    W = S * 2
    im = Image.new("RGBA", (W, W), (124, 28, 30, 255))
    d = ImageDraw.Draw(im, "RGBA")
    rng = rng_for(SEED, 303, c, r)
    for _ in range(90):
        x, y = rng.randrange(0, W), rng.randrange(0, W)
        d.point((x, y), fill=(146, 40, 38, 90))
    for _ in range(30):
        x, y = rng.randrange(0, W), rng.randrange(0, W)
        d.point((x, y), fill=(104, 22, 24, 80))
    return im.resize((S, S), Image.LANCZOS)


# ------------------------------------------------------------------ 花圃白石牙石围边（整圃一圈圆角汉白玉压顶石，宽 8 源 px = 16 设计 px）
def draw_flowerbed_curbs(img: Image.Image, terrain: list[str]) -> None:
    """每块矩形花圃 g 外框画一圈连续加宽的汉白玉圆角压顶石（宽 8 源 px = 16 设计 px，内芯透明露出草土立物）。"""
    from PIL import ImageChops

    layer = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = LayerCanvas(layer, scale=1.0)

    gset = {(c, r) for r in range(ROWS) for c in range(COLS) if terrain[r][c] == "g"}
    comps: list[set[tuple[int, int]]] = []
    seen: set[tuple[int, int]] = set()
    for cell in sorted(gset):
        if cell in seen:
            continue
        comp = {cell}
        seen.add(cell)
        stack = [cell]
        while stack:
            cx, cy = stack.pop()
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nb = (cx + dx, cy + dy)
                if nb in gset and nb not in seen:
                    seen.add(nb)
                    comp.add(nb)
                    stack.append(nb)
        comps.append(comp)

    cw = 8
    for comp in comps:
        c0 = min(c for c, _ in comp)
        c1 = max(c for c, _ in comp)
        r0 = min(r for _, r in comp)
        r1 = max(r for _, r in comp)
        if len(comp) != (c1 - c0 + 1) * (r1 - r0 + 1):
            continue
        x0, y0, x1, y1 = c0 * S, r0 * S, (c1 + 1) * S, (r1 + 1) * S
        # 单圃独立小层画完整石框，再抠出内孔，alpha_composite 到 layer（不破坏已有像素）
        pad = 4
        sub = Image.new("RGBA", (x1 - x0 + 2 * pad, y1 - y0 + 2 * pad), (0, 0, 0, 0))
        sd = LayerCanvas(sub, scale=1.0)
        ox, oy = x0 - pad, y0 - pad
        # 内圈土面柔影与外圈石体
        sd.rrect((x0 - ox, y0 - oy, x1 - ox - 1, y1 - oy - 1), 4, fill=rgba((166, 162, 148)), outline=rgba((104, 102, 92)), width=1)
        sd.rrect((x0 - ox, y0 - oy, x1 - ox - 1, y1 - oy - 4), 4, fill=rgba((214, 210, 196)))
        sd.line([(x0 - ox + 2, y0 - oy + 2), (x1 - ox - 3, y0 - oy + 2)], fill=rgba((248, 244, 232), 230), width=1)
        sd.line([(x0 - ox + 2, y0 - oy + 2), (x0 - ox + 2, y1 - oy - 4)], fill=rgba((248, 244, 232), 180), width=1)
        # 宽间距整石细缝（1 格一道，去尺刻度密线）
        for gx in range(x0 + S, x1 - cw, S):
            if gx - x0 > cw + 2 and x1 - gx > cw + 2:
                sd.line([(gx - ox, y0 - oy + 2), (gx - ox, y0 - oy + cw - 1)], fill=rgba((138, 136, 124), 130), width=1)
                sd.line([(gx - ox, y1 - oy - cw + 1), (gx - ox, y1 - oy - 3)], fill=rgba((128, 126, 114), 120), width=1)
        for gy in range(y0 + S, y1 - cw, S):
            if gy - y0 > cw + 2 and y1 - gy > cw + 2:
                sd.line([(x0 - ox + 2, gy - oy), (x0 - ox + cw - 1, gy - oy)], fill=rgba((138, 136, 124), 130), width=1)
                sd.line([(x1 - ox - cw + 1, gy - oy), (x1 - ox - 3, gy - oy)], fill=rgba((128, 126, 114), 120), width=1)
        # 挖出内圈透明孔
        m = Image.new("L", sub.size, 0)
        ImageDraw.Draw(m).rounded_rectangle(
            (x0 - ox + cw, y0 - oy + cw, x1 - ox - cw - 1, y1 - oy - cw - 1), radius=3, fill=255
        )
        sub.putalpha(ImageChops.subtract(sub.getchannel("A"), m))
        layer.alpha_composite(sub, (int(ox), int(oy)))
    img.alpha_composite(layer)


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
    # Raised bridge-head fascia and cap lines clarify the stone crossing while keeping the three-cell span.
    b_rows = sorted({r for _, r in bridge_cells})
    for head_r, top_edge in ((b_rows[0], True), (b_rows[-1], False)):
        head = [(c, r) for c, r in bridge_cells if r == head_r]
        if not head:
            continue
        c0, c1 = min(c for c, _ in head), max(c for c, _ in head)
        y0 = head_r * S + (0 if top_edge else S - 9)
        d.rectangle((c0 * S + 2, y0, (c1 + 1) * S - 3, y0 + 7), fill=rgba((174, 170, 156), 210))
        hi_y = y0 + (1 if top_edge else 6)
        lo_y = y0 + (6 if top_edge else 1)
        d.line((c0 * S + 3, hi_y, (c1 + 1) * S - 4, hi_y), fill=rgba((246, 242, 226), 220), width=2)
        d.line((c0 * S + 4, lo_y, (c1 + 1) * S - 5, lo_y), fill=rgba((104, 102, 92), 130), width=1)
    img.alpha_composite(layer)


def draw_courtyard_walls(img: Image.Image, wall_cells: set[tuple[int, int]], all_walls: set[tuple[int, int]],
                         doors: set[tuple[int, int]],
                         *, pier_skip: frozenset[tuple[int, int]] = frozenset()) -> None:
    """内院朱红宫墙 + 深黛琉璃瓦帽 + 汉白玉下碱 + 自由端望柱（2026-12-31 批次 A2 统一画法）。

    画法契约：
      * 瓦帽盖满墙顶，朱红墙身与汉白玉下碱只出现在朝南一面；
      * 1 格厚墙 = 上 60% 瓦帽 + 下 40% 墙身；多格厚墙 = 一条宽帽（北侧各行整格）+ 南侧一格整格墙身；
      * 竖墙整格宽瓦帽，只有南端一格露墙身；横墙带的正脊取段内各列帽区间的交集（批次 A5：不再用段首列）；
      * 自由端望柱 = 柱身 + 柱头压在帽端（不再是孤立白方块）；
      * 投影唯一真值在 kunning_ground.paint_shadows：本函数不再烘任何落在非墙格上的柔影。
    """
    wset = set(wall_cells) - set(doors)
    if not wset:
        return

    def h_run(c: int, r: int) -> int:
        a = b = c
        while (a - 1, r) in wset:
            a -= 1
        while (b + 1, r) in wset:
            b += 1
        return b - a + 1

    def v_run(c: int, r: int) -> int:
        a = b = r
        while (c, a - 1) in wset:
            a -= 1
        while (c, b + 1) in wset:
            b += 1
        return b - a + 1

    h_cells = {cell for cell in wset if h_run(*cell) > v_run(*cell)}
    v_cells = wset - h_cells

    def same_run_h(c: int, r: int) -> tuple[int, int]:
        """本格所在列的连续横向主导格竖向区间（= 这条横墙带的厚度）。"""
        a = b = r
        while (c, a - 1) in h_cells:
            a -= 1
        while (c, b + 1) in h_cells:
            b += 1
        return a, b

    def same_run_v(c: int, r: int) -> tuple[int, int]:
        """本格所在行的连续竖向主导格横向区间（= 这条竖墙带的厚度）。"""
        a = b = c
        while (a - 1, r) in v_cells:
            a -= 1
        while (b + 1, r) in v_cells:
            b += 1
        return a, b

    def south_face(c: int, r: int) -> bool:
        """朝南一面是否露出（南邻不是本院墙格）。"""
        return (c, r + 1) not in wset

    CAP_H = int(round(S * 0.60))          # 1 格厚墙的帽高（29 源 px）
    BASE_H = 6                            # 汉白玉下碱高
    CAP_RIDGE = (58, 78, 88)              # 脊线亮色
    CAP_UPPER = (28, 42, 54)              # 上坡（背光）最暗处
    CAP_LOWER = (42, 60, 74)              # 下坡（受光）檐口处
    CAP_EAVE = (20, 32, 40)               # 檐口暗线
    RIB_PITCH = 7.5                       # 瓦垄间距（源 px）

    def band_cap_h(c: int, r: int) -> tuple[int, int]:
        """横墙带（跨整条带）的帽竖向像素区间 [y0, y1)。"""
        ta, tb = same_run_h(c, r)
        if not south_face(c, tb):
            return ta * S, (tb + 1) * S
        if tb > ta:
            return ta * S, tb * S           # 2+ 格厚：南侧一格整格墙身
        return ta * S, ta * S + CAP_H       # 1 格厚：上 60% 帽

    # 横墙带正脊：按行内连续段取各列帽区间的交集（批次 A5），整段共享一条脊线
    rows_h: dict[int, list[int]] = {}
    for (c, r) in h_cells:
        rows_h.setdefault(r, []).append(c)
    ridge_y: dict[tuple[int, int], float] = {}
    for r, cs in rows_h.items():
        cs = sorted(cs)
        i = 0
        while i < len(cs):
            c0 = c1 = cs[i]
            while i + 1 < len(cs) and cs[i + 1] == c1 + 1:
                i += 1
                c1 = cs[i]
            i += 1
            spans = [band_cap_h(c, r) for c in range(c0, c1 + 1)]
            y0 = max(s[0] for s in spans)
            y1 = min(s[1] for s in spans)
            if y1 <= y0:
                y0, y1 = spans[0]
            ry = y0 + (y1 - y0) * 0.45
            for c in range(c0, c1 + 1):
                ridge_y[(c, r)] = ry

    # 逐格拆成「帽」与「朝南墙身」两块
    caps: list[tuple[int, int, int, int, str, float, int, int]] = []   # x0, y0, x1, y1, 朝向, 脊线, 带区间起, 带区间止
    bodies: list[tuple[int, int, int, int, int]] = []        # c, r, x0, y0, x1, y1
    for (c, r) in sorted(wset):
        x, y = c * S, r * S
        if (c, r) in h_cells:
            by0, by1 = band_cap_h(c, r)
            cy0, cy1 = max(by0, y), min(by1, y + S)
            if cy1 > cy0:
                caps.append((x, cy0, x + S, cy1, "h", ridge_y[(c, r)], by0, by1))
            if south_face(c, r) and cy1 < y + S:
                bodies.append((c, r, x, max(cy1, y), x + S, y + S))
        else:
            ca, cb = same_run_v(c, r)
            face = south_face(c, r)
            cap_h = (0 if cb > ca else CAP_H) if face else S
            if cap_h > 0:
                caps.append((max(ca * S, x), y, min((cb + 1) * S, x + S), y + cap_h,
                             "v", (ca + cb + 1) / 2.0 * S, ca * S, (cb + 1) * S))
            if face and cap_h < S:
                bodies.append((c, r, x, y + cap_h, x + S, y + S))

    # 1) 朱红墙身（只画朝南一面）+ 帽沿暗部（格内明暗）+ 汉白玉下碱（南邻不是任何墙时才落地）
    body = Image.new("RGBA", img.size, (0, 0, 0, 0))
    bd_raw = ImageDraw.Draw(body)
    bd = LayerCanvas(body, scale=1.0)
    for (c, r, x0, y0, x1, y1) in bodies:
        h = max(1, y1 - y0)
        for yy in range(y0, y1):
            t = (yy - y0) / float(max(1, h - 1))
            col = mix3((138, 38, 30), (172, 60, 46), min(1.0, t * 1.25))
            bd_raw.line((x0, yy, x1 - 1, yy), fill=col + (255,), width=1)
        # 帽沿压在墙身上沿的暗部（只落在墙格内，不是投影）
        for i in range(min(4, h)):
            a = int(96 * (1 - i / 4.0) ** 1.4)
            bd.rect((x0, y0 + i, x1, y0 + i + 1), fill=(34, 10, 8, a))
        # 腰线（只给整格墙身，19 源 px 的薄墙身放不下）
        if h >= 30:
            wy = y0 + int(h * 0.44)
            bd.rect((x0, wy, x1, wy + 3), fill=rgba((150, 44, 34)))
            bd.line([(x0, wy + 0.5), (x1, wy + 0.5)], fill=rgba((198, 80, 60), 200), width=1)
        # 汉白玉下碱：跟着墙身走（朝南一面露墙身就有下碱，整条墙带统一）
        py0 = y1 - BASE_H
        bd.rect((x0, py0, x1, y1), fill=rgba((172, 168, 154)))
        for bx in range(0, S, 32):
            bc_col = (184, 180, 166) if (bx // 32 + r) % 2 == 0 else (176, 172, 158)
            bd.rect((x0 + bx + 1, py0 + 1, min(x1 - 1, x0 + bx + 30), y1 - 2), fill=rgba(bc_col))
        bd.line([(x0, py0 + 0.5), (x1, py0 + 0.5)], fill=rgba((222, 218, 204), 200), width=1)
        bd.line([(x0, y1 - 0.5), (x1, y1 - 0.5)], fill=rgba((94, 92, 84), 210), width=1)
    img.alpha_composite(body)

    # 2) 瓦帽：横墙竖瓦垄 + 横向正脊；竖墙横瓦垄 + 竖向正脊（瓦帽盖满墙顶，不再露两侧红边）
    cap_layer = Image.new("RGBA", img.size, (0, 0, 0, 0))
    cd_raw = ImageDraw.Draw(cap_layer)
    lc = LayerCanvas(cap_layer, scale=1.0)
    for (x0, y0, x1, y1, orient, ridge, band0, band1) in caps:
        if orient == "h":
            for yy in range(y0, y1):
                if yy < ridge:
                    col = mix3(CAP_RIDGE, CAP_UPPER, min(1.0, (ridge - yy) / max(1.0, ridge - y0)))
                else:
                    col = mix3(CAP_RIDGE, CAP_LOWER, min(1.0, (yy - ridge) / max(1.0, y1 - ridge)))
                cd_raw.line((x0, yy, x1 - 1, yy), fill=col + (255,), width=1)
            k = int(math.ceil((x0 + 2 - RIB_PITCH / 2) / RIB_PITCH))
            while RIB_PITCH / 2 + k * RIB_PITCH <= x1 - 2:
                xx = RIB_PITCH / 2 + k * RIB_PITCH
                lc.line([(xx - 0.9, y0 + 1), (xx - 0.9, y1 - 2)], fill=(14, 24, 32, 140), width=1.2)
                lc.line([(xx + 0.9, y0 + 1), (xx + 0.9, y1 - 2)], fill=(104, 126, 138, 78), width=1.0)
                k += 1
            lc.rect((x0, ridge - 1.6, x1, ridge + 1.6), fill=rgba((44, 62, 74)))
            lc.line([(x0, ridge - 1.1), (x1, ridge - 1.1)], fill=rgba((122, 144, 150), 180), width=1)
            if y1 == band1:
                lc.rect((x0, y1 - 2, x1, y1), fill=rgba(CAP_EAVE))
            if y0 == band0:
                lc.line([(x0, y0 + 0.5), (x1, y0 + 0.5)], fill=rgba((92, 114, 124), 150), width=1)
        else:
            for xx in range(x0, x1):
                if xx < ridge:
                    col = mix3(CAP_RIDGE, CAP_LOWER, min(1.0, (ridge - xx) / max(1.0, ridge - x0)))
                else:
                    col = mix3(CAP_RIDGE, CAP_UPPER, min(1.0, (xx - ridge) / max(1.0, x1 - ridge)))
                cd_raw.line((xx, y0, xx, y1 - 1), fill=col + (255,), width=1)
            k = int(math.ceil((y0 + 2 - RIB_PITCH / 2) / RIB_PITCH))
            while RIB_PITCH / 2 + k * RIB_PITCH <= y1 - 2:
                yy = RIB_PITCH / 2 + k * RIB_PITCH
                lc.line([(x0 + 1, yy - 0.9), (x1 - 2, yy - 0.9)], fill=(14, 24, 32, 140), width=1.2)
                lc.line([(x0 + 1, yy + 0.9), (x1 - 2, yy + 0.9)], fill=(104, 126, 138, 78), width=1.0)
                k += 1
            lc.rect((ridge - 1.6, y0, ridge + 1.6, y1), fill=rgba((44, 62, 74)))
            lc.line([(ridge - 1.1, y0), (ridge - 1.1, y1)], fill=rgba((122, 144, 150), 180), width=1)
            if x0 == band0:
                lc.line([(x0 + 0.5, y0), (x0 + 0.5, y1)], fill=rgba((92, 114, 124), 150), width=1)
            if x1 == band1:
                lc.line([(x1 - 0.5, y0), (x1 - 0.5, y1)], fill=rgba(CAP_EAVE, 210), width=1)
    img.alpha_composite(cap_layer)

    # 3) 自由端望柱：柱身 + 柱头压在帽端（deg<=1 的末端格；L/T 角 deg>=2 永不画）
    pier_lay = Image.new("RGBA", img.size, (0, 0, 0, 0))
    lp = LayerCanvas(pier_lay, scale=1.0)
    PW = 24.0
    for (c, r) in sorted(wset):
        if (c, r) in pier_skip:
            continue
        n_n, n_s = (c, r - 1) in wset, (c, r + 1) in wset
        n_w, n_e = (c - 1, r) in wset, (c + 1, r) in wset
        if int(n_n) + int(n_s) + int(n_w) + int(n_e) > 1:
            continue
        x, y = c * S, r * S
        if n_w and not (n_e or n_n or n_s):
            x0, x1 = x + S - PW - 2, x + S - 2          # 东端自由
        elif n_e and not (n_w or n_n or n_s):
            x0, x1 = x + 2, x + 2 + PW                  # 西端自由
        else:
            x0, x1 = x + (S - PW) / 2, x + (S + PW) / 2  # 南北端自由 / 孤立格
        y0, y1 = y + 1, y + S - 1
        # 柱身（汉白玉，左高光右暗）
        lp.rect((x0, y0, x1, y1), fill=rgba((204, 200, 186)), outline=rgba((108, 106, 96)), width=1)
        lp.rect((x0 + 1, y0 + 1, x0 + 5, y1 - 1), fill=rgba((236, 232, 218)))
        lp.rect((x1 - 5, y0 + 1, x1 - 1, y1 - 1), fill=rgba((166, 162, 148)))
        lp.line([(x0 + 1, y1 - 0.5), (x1 - 1, y1 - 0.5)], fill=rgba((96, 94, 86), 220), width=1)
        # 柱头：略宽的汉白玉块 + 黛瓦小帽，压在帽端
        hx0, hx1, hy0, hy1 = x0 - 3, x1 + 3, y0, y0 + 13
        lp.rect((hx0, hy0 + 4, hx1, hy1), fill=rgba((222, 218, 204)), outline=rgba((108, 106, 96)), width=1)
        lp.line([(hx0 + 1, hy0 + 5), (hx1 - 1, hy0 + 5)], fill=rgba((250, 246, 234), 220), width=1)
        lp.rect((hx0 - 1, hy0, hx1 + 1, hy0 + 4.5), fill=rgba((44, 62, 74)), outline=rgba((20, 32, 40)), width=1)
        lp.line([(hx0, hy0 + 1), (hx1, hy0 + 1)], fill=rgba((116, 138, 144), 180), width=1)
    img.alpha_composite(pier_lay)


def draw_skywell_lanes(img: Image.Image, lane_cells: set[tuple[int, int]], roof_block_cells: set[tuple[int, int]],
                       all_walls: set[tuple[int, int]]) -> None:
    """天沟/火巷（批次 A6）：整条压暗约 25% + 两侧檐口落影 + 沿走向的排水暗沟与石箅。

    画法契约：
      * 火巷是屋面群之间夹出的窄巷，整条比原画法压暗约 25%（与两侧深黛屋面拉开层次，不再像浅灰槽）；
      * 邻屋面一侧画 13 源 px 阶梯落影（最深约 30%）+ 3 源 px 青石压边；
      * 排水暗沟沿火巷主走向居中贯通（2 格宽火巷走在两格中缝上），每隔一格放一枚排水石箅（石框 + 4 道暗槽）；
      * 全部只落在火巷格内，不向屋面格溢出。
    """
    if not lane_cells:
        return
    lset = set(lane_cells)
    layer = Image.new("RGBA", img.size, (0, 0, 0, 0))
    raw = ImageDraw.Draw(layer)
    d = LayerCanvas(layer, scale=1.0)
    rng = rng_for(SEED, 510)
    for (c, r) in sorted(lset):
        x, y = c * S, r * S
        col = jitter3((50, 58, 62), rng, 4)          # 压暗约 25%
        raw.rectangle((x, y, x + S - 1, y + S - 1), fill=col + (255,))
        # 错缝小方砖缝
        for oy in (0, 24):
            off = 12 if ((r * 2 + oy // 24) % 2) else 0
            d.line([(x, y + oy), (x + S, y + oy)], fill=(26, 34, 38, 150), width=1)
            for gx in range(x + off, x + S, 24):
                d.line([(gx, y + oy), (gx, min(y + S, y + oy + 24))], fill=(26, 34, 38, 130), width=1)
        # 邻屋面一侧：檐口阶梯落影（最深约 30%）+ 3 源 px 青石压边
        for dc, dr in ((0, -1), (0, 1), (-1, 0), (1, 0)):
            if (c + dc, r + dr) not in roof_block_cells:
                continue
            for depth in (13, 9, 6, 3):
                if dc == 0:
                    y0 = y if dr < 0 else y + S - depth
                    d.rect((x, y0, x + S - 1, y0 + depth - 1), fill=(10, 16, 20, 22))
                else:
                    x0 = x if dc < 0 else x + S - depth
                    d.rect((x0, y, x0 + depth - 1, y + S - 1), fill=(10, 16, 20, 22))
            if dc == 0:
                y0 = y if dr < 0 else y + S - 3
                d.rect((x, y0, x + S - 1, y0 + 2), fill=(140, 146, 142, 150))
            else:
                x0 = x if dc < 0 else x + S - 3
                d.rect((x0, y, x0 + 2, y + S - 1), fill=(140, 146, 142, 150))

    # 排水暗沟 + 石箅：按连通块的主走向居中贯通（2 格宽火巷走在两格中缝上）
    seen: set[tuple[int, int]] = set()
    for start_cell in sorted(lset):
        if start_cell in seen:
            continue
        comp = {start_cell}
        stack = [start_cell]
        while stack:
            cc, rr = stack.pop()
            for dc, dr in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nb = (cc + dc, rr + dr)
                if nb in lset and nb not in comp:
                    comp.add(nb)
                    stack.append(nb)
        seen |= comp
        cs = [c for c, _ in comp]
        rs = [r for _, r in comp]
        cc0, cc1, rr0, rr1 = min(cs), max(cs), min(rs), max(rs)
        if (rr1 - rr0) >= (cc1 - cc0):
            cx = (cc0 + cc1 + 1) / 2.0 * S
            for rr in range(rr0, rr1 + 1):
                y = rr * S
                d.rect((cx - 3, y, cx + 3, y + S), fill=(24, 32, 36, 200))
                d.line([(cx - 3, y), (cx - 3, y + S)], fill=(104, 118, 120, 130), width=1)
                d.line([(cx + 3, y), (cx + 3, y + S)], fill=(92, 106, 110, 110), width=1)
                if rr % 2 == 0:
                    gy = y + S / 2.0
                    d.rrect((cx - 8, gy - 12, cx + 8, gy + 12), 2, fill=(72, 80, 82, 255), outline=(22, 28, 32, 255), width=1)
                    for k in range(4):
                        sy = gy - 8 + k * 5.3
                        d.line([(cx - 5, sy), (cx + 5, sy)], fill=(14, 20, 24, 240), width=2)
        else:
            cy = (rr0 + rr1 + 1) / 2.0 * S
            for cc in range(cc0, cc1 + 1):
                x = cc * S
                d.rect((x, cy - 3, x + S, cy + 3), fill=(24, 32, 36, 200))
                d.line([(x, cy - 3), (x + S, cy - 3)], fill=(104, 118, 120, 130), width=1)
                d.line([(x, cy + 3), (x + S, cy + 3)], fill=(92, 106, 110, 110), width=1)
                if cc % 2 == 0:
                    gx = x + S / 2.0
                    d.rrect((gx - 12, cy - 8, gx + 12, cy + 8), 2, fill=(72, 80, 82, 255), outline=(22, 28, 32, 255), width=1)
                    for k in range(4):
                        sx = gx - 8 + k * 5.3
                        d.line([(sx, cy - 5), (sx, cy + 5)], fill=(14, 20, 24, 240), width=2)
    img.alpha_composite(layer)


# ------------------------------------------------------------------ 深黛筒瓦屋面分块（悬山青瓦 · 大瓦垄 · 正脊吻兽 · 垂脊 · 檐口瓦当）
def draw_slate_roof_block(img: Image.Image, box_tiles: tuple[int, int, int, int], *,
                          seed_off: int = 0, facing: str = "south",
                          cells: set[tuple[int, int]] | None = None) -> None:
    """深黛筒瓦屋面分块：正脊 + 两端吻兽 + 垂脊 + 上下坡明暗差 + 檐口瓦当/朱红封檐板 + 每块不同 seed 的瓦色斑驳。

    画法契约（批次 A3/A4）：
      * 上坡（背光）暗、下坡（受光）亮，两坡在正脊处交界；正脊两端各一尊吻兽；
      * 垂脊沿本块左右边缘从正脊落到檐口（按 cells 掩膜逐段取最左/最右格，L 形屋面也连续）；
      * 瓦垄间距 7.5 源 px；每块按 seed_off 取不同整体色偏与深浅斑，去掉「8 块一模一样」的复制感；
      * 檐口 = 朱红封檐板 + 青黛瓦当 + 一道汉白玉压边；
      * cells 缺省 = 整块矩形；给了 cells 就只画这些格（东南角并入东外圈屋面的 L 形块用）。
    """
    c0, r0, c1, r1 = box_tiles
    full = {(cc, rr) for cc in range(c0, c1 + 1) for rr in range(r0, r1 + 1)}
    cells = {(cc, rr) for (cc, rr) in (cells or full) if (cc, rr) in full}
    if not cells:
        return
    LW, LH = (c1 - c0 + 1) * S, (r1 - r0 + 1) * S
    SS = 2
    W, H = LW * SS, LH * SS
    rng = rng_for(SEED, 800, seed_off)

    def T(col: Sequence[int]) -> tuple[int, int, int]:
        """每块整体色偏：偏冷/偏暖各几档，避免整片屋面一个色。"""
        d = rng.choice((-5, -3, -1, 0, 1, 3, 5))
        return (max(0, min(255, col[0] + d)), max(0, min(255, col[1] + d // 2)), max(0, min(255, col[2] - d)))

    im = Image.new("RGBA", (W, H), T((26, 38, 50)) + (255,))
    d_raw = ImageDraw.Draw(im)

    def grad_y_src(ys0, ys1, c_top, c_bot):
        n = max(1, int(round((ys1 - ys0) * SS)))
        for i in range(n):
            t = i / max(1, n - 1)
            col = tuple(int(c_top[k] + (c_bot[k] - c_top[k]) * t) for k in range(3)) + (255,)
            y = int(round(ys0 * SS)) + i
            d_raw.line((2 * SS, y, W - 2 * SS, y), fill=col, width=1)

    ridge_y = LH * 0.34 if facing != "north" else LH * 0.66
    eave_band = 11.0
    far = (2.0, ridge_y - 2.5)
    near = (ridge_y + 2.5, LH - eave_band - 1.0)
    # 上坡（背光）暗、下坡（受光）亮：两坡明暗差
    grad_y_src(far[0], far[1], T((20, 32, 44)), T((28, 42, 56)))
    grad_y_src(near[0], near[1], T((38, 54, 70)), T((50, 68, 86)))

    lc = LayerCanvas(im, scale=float(SS))
    inset = 4.0
    rib_pitch = 7.5  # 源 px
    n_rib = max(4, int(round((LW - 2 * inset) / rib_pitch)))
    step = (LW - 2 * inset) / n_rib
    rib_xs = [inset + step * i for i in range(n_rib + 1)]
    for st, ed in (far, near):
        # 宽间距约 40 源 px 极淡瓦当横线（alpha 极低，只在 LayerCanvas 局部补丁混合）
        n_lines = max(1, int((ed - st) / 40.0))
        for k in range(1, n_lines + 1):
            yy = st + (ed - st) * k / (n_lines + 1)
            lc.line([(3.5, yy), (LW - 3.5, yy)], fill=(14, 22, 32, 20), width=0.9)
        for xx in rib_xs:
            lc.line([(xx - 0.9, st), (xx - 0.9, ed)], fill=(12, 22, 32, 140), width=1.2)
            lc.line([(xx + 0.9, st), (xx + 0.9, ed)], fill=(98, 120, 134, 82), width=1.0)

    # 瓦色斑驳：每块按 seed_off 取不同分布的深浅斑（去 8 块复制感）
    blot = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    bdraw = ImageDraw.Draw(blot, "RGBA")
    for _ in range(max(6, int(LW * LH / 5200))):
        bx = rng.uniform(8 * SS, W - 8 * SS)
        by = rng.uniform(6 * SS, (LH - eave_band - 4) * SS)
        bw_, bh_ = rng.uniform(9, 26) * SS, rng.uniform(5, 13) * SS
        if rng.random() < 0.55:
            bdraw.ellipse((bx - bw_ / 2, by - bh_ / 2, bx + bw_ / 2, by + bh_ / 2), fill=(8, 16, 24, rng.randrange(30, 66)))
        else:
            bdraw.ellipse((bx - bw_ / 2, by - bh_ / 2, bx + bw_ / 2, by + bh_ / 2), fill=(124, 150, 164, rng.randrange(18, 40)))
    im.alpha_composite(blot.filter(ImageFilter.GaussianBlur(3 * SS)))

    # 正脊（深黛脊身 + 脊线高光）+ 两端吻兽
    lc.rect((2.0, ridge_y - 2.4, LW - 2.0, ridge_y + 2.4), fill=T((32, 48, 62)), outline=rgba((18, 28, 38)), width=1.0)
    lc.line([(3.0, ridge_y - 1.2), (LW - 3.0, ridge_y - 1.2)], fill=rgba((110, 130, 140), 170), width=1.0)
    ridge_row = r0 + int(ridge_y // S)
    xs = sorted(cc for (cc, r_) in cells if r_ == ridge_row)
    if xs:
        lx, rx = (xs[0] - c0) * S, (xs[-1] - c0 + 1) * S
        for bx_, sgn in ((lx + 7.0, 1.0), (rx - 7.0, -1.0)):
            # 吻兽：脊端向上向内卷起的兽头（深黛身 + 亮边）
            lc.poly([(bx_ - sgn * 6.0, ridge_y + 2.6), (bx_ + sgn * 6.0, ridge_y + 2.6),
                     (bx_ + sgn * 7.0, ridge_y - 7.0), (bx_ + sgn * 2.5, ridge_y - 14.0),
                     (bx_ - sgn * 5.0, ridge_y - 10.5)],
                    fill=T((46, 66, 82)), outline=rgba((16, 26, 36)), width=0.9)
            lc.line([(bx_ - sgn * 2.5, ridge_y - 10.0), (bx_ + sgn * 3.0, ridge_y - 12.5)],
                    fill=rgba((150, 174, 186), 220), width=1.2)

    # 垂脊：沿本块左右边缘从正脊落到檐口（按 cells 掩膜逐段取最左/最右格）
    spans: list[tuple[float, float, float, float]] = []
    prev = None
    y_start = 0.0
    for rr in range(r0, r1 + 2):
        xs = sorted(cc for (cc, r_) in cells if r_ == rr)
        span = ((xs[0] - c0) * S, (xs[-1] - c0 + 1) * S) if xs else None
        if span != prev:
            if prev is not None:
                spans.append((y_start, (rr - r0) * S, prev[0], prev[1]))
            prev = span
            y_start = (rr - r0) * S
    y_lo, y_hi = (ridge_y + 2.5, LH - eave_band - 1.0) if facing != "north" else (eave_band + 1.0, ridge_y - 2.5)
    for (ya, yb, lx, rx) in spans:
        ya, yb = max(ya, y_lo), min(yb, y_hi)
        if yb - ya < 2:
            continue
        for xa, xb in ((lx + 1.0, lx + 8.0), (rx - 8.0, rx - 1.0)):
            lc.rect((xa, ya, xb, yb), fill=T((30, 48, 62)), outline=rgba((14, 24, 34)), width=0.8)
            lc.line([(xa + 1.4, ya), (xa + 1.4, yb)], fill=rgba((118, 142, 156), 190), width=1.0)

    # 檐口：朱红封檐板与青黛瓦当（低饱和黛瓦圆当，非白珠）+ 汉白玉压边
    if facing != "north":
        f0, f1 = LH - eave_band, LH - 4.5
    else:
        f0, f1 = 2.0, eave_band
    lc.rect((2.0, f0, LW - 2.0, f1), fill=rgba((116, 40, 32)))
    lc.line([(2.0, f0 + 0.6), (LW - 2.0, f0 + 0.6)], fill=rgba((166, 128, 72), 170), width=1.0)
    cy = (f0 + f1) * 0.5
    for cx in rib_xs:
        lc.ellipse((cx - 2.1, cy - 2.0, cx + 2.1, cy + 2.0), fill=rgba((68, 88, 98)), outline=rgba((22, 36, 44)), width=0.9)
    if facing != "north":
        lc.rect((2.0, LH - 4.8, LW - 2.0, LH - 1.5), fill=rgba((150, 148, 138)))
    else:
        lc.rect((2.0, 1.5, LW - 2.0, 4.8), fill=rgba((150, 148, 138)))

    im = im.resize((LW, LH), Image.LANCZOS)
    # cells 掩膜：只画掩膜内的格（L 形屋面用），边缘描边只画在与非屋面格相邻的边上
    masked = len(cells) < len(full)
    if masked:
        m = Image.new("L", (LW, LH), 0)
        md = ImageDraw.Draw(m)
        for (cc, rr) in cells:
            md.rectangle(((cc - c0) * S, (rr - r0) * S, (cc - c0 + 1) * S - 1, (rr - r0 + 1) * S - 1), fill=255)
        im.putalpha(m)
    bd = ImageDraw.Draw(im)
    for (cc, rr) in sorted(cells):
        xa, ya = (cc - c0) * S, (rr - r0) * S
        xb, yb = xa + S - 1, ya + S - 1
        if (cc - 1, rr) not in cells:
            bd.line((xa, ya, xa, yb), fill=(22, 32, 40, 255), width=1)
        if (cc + 1, rr) not in cells:
            bd.line((xb, ya, xb, yb), fill=(22, 32, 40, 255), width=1)
        if (cc, rr - 1) not in cells:
            bd.line((xa, ya, xb, ya), fill=(22, 32, 40, 255), width=1)
        if (cc, rr + 1) not in cells:
            bd.line((xa, yb, xb, yb), fill=(22, 32, 40, 255), width=1)
    img.alpha_composite(im, (c0 * S, r0 * S))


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
        bd = ImageDraw.Draw(base_layer, "RGBA")
        ys = [p[1] for p in pts]
        yy0, yy1 = int(max(0, min(ys) * 2)), int(min(u.h, max(ys) * 2 + 4))
        for py in range(yy0, yy1):
            t = (py / 2 - min(ys)) / max(1.0, (max(ys) - min(ys)))
            col = mix3(base_a, base_b, t * 0.85)
            bd.line((0, py, u.w, py), fill=col + (255,), width=1)

        # 瓦垄单独画在一层（瓦垄彼此平行不重叠，可直接画；随后整体 alpha_composite 到坡面底色上）
        rib_layer = Image.new("RGBA", u.img.size, (0, 0, 0, 0))
        rd = ImageDraw.Draw(rib_layer, "RGBA")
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
        od = ImageDraw.Draw(ov, "RGBA")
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
    YE1 = 9.8
    Rx0, Rx1 = 24.5, 40.5
    # 大殿建筑体量底衬：深黛筒瓦裙房屋面（有真实瓦垄/瓦节纹理，金瓦大屋顶坐在连续屋面群上，四周绝无纯棕块）
    u.rect((X(20.0), Y(2.0), X(45.0), Y(15.95)), fill=(28, 42, 54, 255))
    for k in range(130):
        xx = 20.06 + k * 0.192
        u.line(((X(xx), Y(2.0)), (X(xx), Y(15.95))), fill=(18, 28, 38, 180), width=2)
        u.line(((X(xx + 0.035), Y(2.0)), (X(xx + 0.035), Y(15.95))), fill=(82, 104, 118, 70), width=1.4)
    for k in range(18):
        yy = 2.4 + k * 0.78
        u.line(((X(20.0), Y(yy)), (X(45.0), Y(yy))), fill=(14, 26, 38, 26), width=1.2)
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

    # 仅保留正脊两端向下的前坡垂脊（从正脊下缘起笔，绝不穿过鸱吻尖角、不与侧脊交叉成十字）
    hip_ridge((X(Rx0), Y(YR + 0.14)), (X(21.0), Y(YE1 - 0.15)), 9.0)
    hip_ridge((X(Rx1), Y(YR + 0.14)), (X(44.0), Y(YE1 - 0.15)), 9.0)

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
        ex0, ey0 = X(end_x - sgn * 0.06), Y(YR - 0.52)
        u.arc((ex0 - 5.5, ey0 - 5.0, ex0 + 5.5, ey0 + 5.0), 40 if sgn > 0 else 110, 280 if sgn > 0 else 320,
              fill=(130, 80, 26, 235), width=2.2)
        u.line([(ex0 - sgn * 2, ey0 + 3), (ex0 + sgn * 3, ey0 + 5)], fill=(140, 88, 30, 210), width=1.6)

    # ---- 上檐檐口：飞椽檐板 + 瓦当滴水 + 斗拱彩画层 ----
    def eave_line(y_t: float, x_l: float, x_r: float, upturn: float, label: str, thick: float = 0.22) -> float:
        # 檐口曲线（两端微翘）：用分段折线近似，左右翘起 upturn 格
        n = 80
        pts_top = []
        for i in range(n + 1):
            f = i / n
            xx = x_l + (x_r - x_l) * f
            edge = max(0.0, (abs(xx - 32.5) - 10.5) / 2.5)
            yy = y_t - upturn * min(1.0, edge) ** 2
            pts_top.append((X(xx), Y(yy)))
        poly_pts = pts_top + [(X(x_r), Y(y_t + thick)), (X(x_l), Y(y_t + thick))]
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
        return y_t + thick

    after_e1 = eave_line(YE1, 20.0, 45.0, 0.32, "upper")

    # 斗拱带（紧凑雅致，朱红/石绿/靛青/描金交替小斗拱块，纯几何无文字）
    dgc_y0 = YE1 + 0.22
    dgc_h = 0.66
    u.rect((X(19.8), Y(dgc_y0), X(45.2), Y(dgc_y0 + dgc_h)), fill=(66, 30, 22, 255))
    for k in range(24):
        tx = 20.2 + k * 1.04
        cx0, cy0 = X(tx), Y(dgc_y0 + 0.05)
        u.rect((cx0 - 6.5, cy0, cx0 + 6.5, cy0 + 7), fill=(196, 66, 44, 255), outline=(56, 24, 18, 255), width=1)
        u.rect((cx0 - 12, cy0 + 6, cx0 + 12, cy0 + 12), fill=(52, 102, 92, 255), outline=(222, 176, 88, 230), width=1)
        u.rect((cx0 - 16, cy0 + 11, cx0 + 16, cy0 + 18), fill=(44, 84, 112, 255), outline=(222, 176, 88, 220), width=1)
        u.rect((cx0 - 4, cy0 + 13, cx0 + 4, cy0 + 18), fill=(226, 178, 90, 255))

    # 重檐之间平板枋 / 金漆额枋带（旋子彩画色块）
    bf_y0 = dgc_y0 + dgc_h
    bf_h = 0.60
    u.rect((X(20.2), Y(bf_y0), X(44.8), Y(bf_y0 + bf_h)), fill=(146, 44, 34, 255))
    u.line(((X(20.2), Y(bf_y0 + 0.05)), (X(44.8), Y(bf_y0 + 0.05))), fill=(238, 192, 104, 255), width=2)
    u.line(((X(20.2), Y(bf_y0 + bf_h - 0.05)), (X(44.8), Y(bf_y0 + bf_h - 0.05))), fill=(238, 192, 104, 255), width=2)
    for k in range(11):
        tx = 20.6 + k * 2.2
        cxp = X(tx + 1.0)
        u.rect((cxp - 32, Y(bf_y0 + 0.14), cxp + 32, Y(bf_y0 + bf_h - 0.14)), fill=(38, 86, 104, 255))
        u.ellipse((cxp - 9, Y(bf_y0 + 0.17), cxp + 9, Y(bf_y0 + bf_h - 0.17)), fill=(68, 128, 108, 255), outline=(232, 186, 98, 230), width=2)
        u.ellipse((cxp - 3, Y(bf_y0 + 0.24), cxp + 3, Y(bf_y0 + bf_h - 0.24)), fill=(236, 190, 96, 255))

    # ================= 下檐（副阶重檐，抬高至 y_tile 11.28..12.30，檐口底约 y_design 1196，远离 row 16 玩家头顶 1342） =================
    YL_TOP = bf_y0 + bf_h - 0.02
    YE2 = 12.30
    glazed_slope(
        [(X(21.6), Y(YL_TOP)), (X(43.4), Y(YL_TOP)), (X(44.6), Y(YE2)), (X(20.4), Y(YE2))],
        (X(21.6), Y(YL_TOP)), (X(43.4), Y(YL_TOP)),
        (X(20.4), Y(YE2)), (X(44.6), Y(YE2)), n_ribs=110, tone="front", seed=21,
    )
    # 下檐两侧 4 块戗角余隙：全部用 glazed_slope 铺同密度金琉璃瓦垄，绝无平涂土棕三角补丁
    glazed_slope(
        [(X(20.0), Y(YL_TOP - 0.12)), (X(21.6), Y(YL_TOP)), (X(20.4), Y(YE2)), (X(20.0), Y(YE2))],
        (X(20.0), Y(YL_TOP - 0.12)), (X(21.6), Y(YL_TOP)),
        (X(20.0), Y(YE2)), (X(20.4), Y(YE2)), n_ribs=12, tone="hip", seed=22,
    )
    glazed_slope(
        [(X(43.4), Y(YL_TOP)), (X(45.0), Y(YL_TOP - 0.12)), (X(45.0), Y(YE2)), (X(44.6), Y(YE2))],
        (X(43.4), Y(YL_TOP)), (X(45.0), Y(YL_TOP - 0.12)),
        (X(44.6), Y(YE2)), (X(45.0), Y(YE2)), n_ribs=12, tone="hip", seed=23,
    )
    glazed_slope(
        [(X(21.6), Y(YL_TOP)), (X(20.4), Y(YE2)), (X(19.4), Y(YE2 - 0.35))],
        (X(21.6), Y(YL_TOP)), (X(21.6), Y(YL_TOP)),
        (X(19.4), Y(YE2 - 0.35)), (X(20.4), Y(YE2)), n_ribs=9, tone="hip", seed=24,
    )
    glazed_slope(
        [(X(43.4), Y(YL_TOP)), (X(45.6), Y(YE2 - 0.35)), (X(44.6), Y(YE2))],
        (X(43.4), Y(YL_TOP)), (X(43.4), Y(YL_TOP)),
        (X(44.6), Y(YE2)), (X(45.6), Y(YE2 - 0.35)), n_ribs=9, tone="hip", seed=25,
    )
    hip_ridge((X(21.6), Y(YL_TOP)), (X(20.2), Y(YE2 - 0.05)), 7.0)
    hip_ridge((X(43.4), Y(YL_TOP)), (X(44.8), Y(YE2 - 0.05)), 7.0)
    eave_line(YE2, 19.4, 45.6, 0.34, "lower", thick=0.16)

    # 下檐下方通长朱漆梁枋衬底（全宽 cols 20..45 贯通，落在 rows 12–15 的 # 墙格内）
    board_y0, board_y1 = YE2 + 0.14, 13.66
    u.rect((X(20.0), Y(board_y0), X(45.0), Y(board_y1)), fill=(124, 32, 26, 255))
    u.line(((X(20.0), Y(board_y0 + 0.04)), (X(45.0), Y(board_y0 + 0.04))), fill=(232, 186, 96, 235), width=2)
    u.line(((X(20.0), Y(board_y1 - 0.05)), (X(45.0), Y(board_y1 - 0.05))), fill=(232, 186, 96, 235), width=2)
    for k in range(13):
        tx = 20.4 + k * 1.92
        if abs((tx + 0.9) - 32.5) < 3.4:
            continue
        cxp = X(tx + 0.9)
        u.rect((cxp - 26, Y(board_y0 + 0.16), cxp + 26, Y(board_y1 - 0.16)), fill=(34, 78, 92, 255))
        u.ellipse((cxp - 7, Y(board_y0 + 0.2), cxp + 7, Y(board_y1 - 0.2)), fill=(58, 118, 104, 255), outline=(230, 186, 100, 220), width=1.5)

    # 深檐柔影（投在檐下梁枋上段，全部在 # 格内）
    sh_top = YE2 + 0.16
    for i in range(8):
        a = int(120 * (1 - i / 8) ** 1.5)
        u.line(((X(20.0), Y(sh_top + i * 0.04)), (X(45.0), Y(sh_top + i * 0.04))), fill=(28, 12, 8, a), width=3)

    # ================= 描金蓝匾（高挂高檐额枋处：y_tile 12.56..13.50 → 世界 y_design ≈ 1206..1296，底边 ≤1300，玩家头顶 1342 压不到） =================
    pl_cx = X(32.5)
    pl_y0, pl_y1 = Y(12.56), Y(13.50)
    pl_w = 5.2 * S
    sh_l = Image.new("RGBA", u.img.size, (0, 0, 0, 0))
    ImageDraw.Draw(sh_l, "RGBA").rounded_rectangle(
        ((pl_cx - pl_w / 2) * 2 - 8, pl_y0 * 2 - 4, (pl_cx + pl_w / 2) * 2 + 8, pl_y1 * 2 + 10),
        radius=12, fill=(14, 8, 6, 135)
    )
    sh_l = sh_l.filter(ImageFilter.GaussianBlur(5))
    u.img.alpha_composite(sh_l)
    # 挂环（挂在梁枋下）
    for gx in (pl_cx - pl_w * 0.32, pl_cx + pl_w * 0.32):
        u.rect((gx - 3.5, pl_y0 - 6, gx + 3.5, pl_y0 + 4), fill=(230, 186, 98, 255), outline=(96, 60, 20, 255), width=1)
    # 外金框与髹漆内框
    u.rrect((pl_cx - pl_w / 2 - 5, pl_y0 - 3, pl_cx + pl_w / 2 + 5, pl_y1 + 3), 7, fill=(236, 194, 104, 255), outline=(96, 60, 20, 255), width=2.2)
    u.rrect((pl_cx - pl_w / 2, pl_y0 + 2, pl_cx + pl_w / 2, pl_y1 - 2), 5, fill=(182, 130, 50, 255), outline=(255, 232, 160, 230), width=1.8)
    inset = 6.0
    u.rrect((pl_cx - pl_w / 2 + inset, pl_y0 + inset, pl_cx + pl_w / 2 - inset, pl_y1 - inset), 4,
            fill=(26, 38, 56, 255), outline=(246, 210, 124, 240), width=1.8)

    # 内部纯装饰：中心宝相花 + 左右严格镜像的如意祥云卷纹（生成右侧点列后对 pl_cx 镜像，去散点小菱形、无铁丝钩）
    mid_y = (pl_y0 + pl_y1) / 2
    for k in range(8):
        ang_p = k * math.pi / 4
        px = pl_cx + math.cos(ang_p) * 10.5
        py = mid_y + math.sin(ang_p) * 8.5
        u.ellipse((px - 4.0, py - 2.8, px + 4.0, py + 2.8), fill=(208, 162, 76, 235))
    u.ellipse((pl_cx - 6.2, mid_y - 6.2, pl_cx + 6.2, mid_y + 6.2), fill=(250, 222, 146, 255), outline=(130, 88, 30, 220), width=1.3)
    u.ellipse((pl_cx - 2.4, mid_y - 2.4, pl_cx + 2.4, mid_y + 2.4), fill=(150, 98, 34, 255))

    def spiral_local(cx0: float, cy0: float, r0: float, phase_deg: float, turns: float) -> list[tuple[float, float]]:
        pts: list[tuple[float, float]] = []
        n = 40
        for ii in range(n + 1):
            t = ii / n
            ang = math.radians(phase_deg + t * turns * 360.0)
            rr = r0 * (1.0 - 0.74 * t)
            pts.append((cx0 + math.cos(ang) * rr, cy0 + math.sin(ang) * rr))
        return pts

    # 右侧祥云一组：主卷云头 + 副卷云头 + 流畅云尾连接
    main_curl = spiral_local(52.0, -2.0, 11.0, 175.0, 1.28)
    sub_curl = spiral_local(84.0, 1.5, 7.5, 200.0, 1.22)
    tail1 = [(30.0, 5.5), (35.0, 3.5), (main_curl[0][0], main_curl[0][1])]
    tail2 = [(main_curl[0][0] + 3.0, 7.5), (62.0, 8.0), (72.0, 6.5), (sub_curl[0][0] - 2.0, sub_curl[0][1] + 3.0)]
    tail3 = [(sub_curl[0][0] + 4.0, 5.5), (99.0, 4.0), (106.0, 1.0)]
    cloud_strokes = [tail1, main_curl, tail2, sub_curl, tail3]
    for sgn in (1, -1):
        for stroke in cloud_strokes:
            pts_m = [(pl_cx + sgn * dx, mid_y + dy) for dx, dy in stroke]
            u.line(pts_m, fill=(232, 188, 100, 235), width=2.4)

    # ================= 檐下柱廊上段与贯通金漆额枋（y_tile 13.66..15.96 全在 # 格，col 29 额枋不再断截） =================
    # 朱漆檐下墙身/挂落底
    u.rect((X(20.0), Y(13.62), X(45.0), Y(15.98)), fill=(118, 30, 26, 255))
    # 檐柱上段（对齐下方朱红圆柱 col_xs，穿过 rows 14–15 的 # 格接到额枋）
    col_xs = [20.65, 23.25, 25.85, 28.45, 36.55, 39.15, 41.75, 44.35]

    def draw_red_pillar(ctx_tile: float, y_top_t: float, y_bot_t: float, with_base: bool = True) -> None:
        cxp = X(ctx_tile)
        cw = 8.5
        u.rect((cxp - cw, Y(y_top_t), cxp + cw, Y(y_bot_t)), fill=(178, 52, 38, 255))
        u.rect((cxp - cw, Y(y_top_t), cxp - cw * 0.4, Y(y_bot_t)), fill=(216, 84, 60, 255))
        u.rect((cxp + cw * 0.38, Y(y_top_t), cxp + cw, Y(y_bot_t)), fill=(112, 26, 22, 255))
        u.rect((cxp - cw - 1, Y(y_top_t), cxp + cw + 1, Y(y_top_t + 0.10)), fill=(224, 176, 88, 255))
        if with_base:
            u.ellipse((cxp - cw - 2, Y(y_bot_t - 0.24), cxp + cw + 2, Y(y_bot_t - 0.06)), fill=(226, 222, 206, 255), outline=(118, 116, 104, 255), width=1.4)
            u.rect((cxp - cw - 1.5, Y(y_bot_t - 0.16), cxp + cw + 1.5, Y(y_bot_t + 0.12)), fill=(198, 194, 180, 255))
            u.line(((cxp - cw, Y(y_bot_t - 0.12)), (cxp + cw, Y(y_bot_t - 0.12))), fill=(244, 240, 226, 220), width=2)

    for ctx in col_xs:
        draw_red_pillar(ctx, 13.62, 15.10, with_base=False)

    # 连续双道金漆额枋横带（贯通 cols 20..45，全在 row 14–15 # 格，绝不在 col 29 断截）
    for beam_y0, beam_h in ((14.28, 0.46), (14.96, 0.96)):
        u.rect((X(20.0), Y(beam_y0), X(45.0), Y(beam_y0 + beam_h)), fill=(154, 46, 34, 255))
        u.line(((X(20.0), Y(beam_y0 + 0.05)), (X(45.0), Y(beam_y0 + 0.05))), fill=(240, 194, 104, 255), width=2)
        u.line(((X(20.0), Y(beam_y0 + beam_h - 0.05)), (X(45.0), Y(beam_y0 + beam_h - 0.05))), fill=(240, 194, 104, 255), width=2)
        bx = 20.35
        while bx < 44.2:
            if beam_h > 0.6:
                u.rect((X(bx), Y(beam_y0 + 0.18), X(bx + 1.3), Y(beam_y0 + beam_h - 0.18)), fill=(40, 92, 96, 255))
                u.ellipse((X(bx + 0.52), Y(beam_y0 + 0.26), X(bx + 0.78), Y(beam_y0 + beam_h - 0.26)), fill=(236, 190, 96, 235))
            else:
                u.rect((X(bx), Y(beam_y0 + 0.13), X(bx + 1.2), Y(beam_y0 + beam_h - 0.13)), fill=(40, 92, 96, 255))
            bx += 1.75

    # ================= 侧次间朱红柱廊隔扇立面（rows 16–21 的 # 墙格：cols 20–28 与 36–44；疏朗步步锦 + 裙板描金） =================
    for side_l, side_r in ((20.0, 29.0), (35.0, 45.0)):
        u.rect((X(side_l), Y(15.95), X(side_r), Y(22.98)), fill=(138, 42, 34, 255))
        # 格扇心：深朱漆底 + 疏朗步步锦棂格（竖棂间距 0.5 格、横棂 0.52 格，成规整方格步步锦而非密网车库门）
        u.rect((X(side_l + 0.14), Y(16.18), X(side_r - 0.14), Y(20.10)), fill=(108, 28, 25, 255))
        # 按 2 格一开间分扇框
        bay_x = int(side_l) + 0.2
        while bay_x < side_r - 0.3:
            bw_b = 1.65
            bx1 = min(side_r - 0.2, bay_x + bw_b)
            u.rect((X(bay_x), Y(16.18), X(bx1), Y(20.10)), fill=(110, 28, 25, 255))
            # 步步锦：外圈框 + 内十字细分棂（稀疏、横平竖直）
            u.rect((X(bay_x + 0.06), Y(16.28), X(bx1 - 0.06), Y(20.0)), outline=(206, 158, 80, 215), width=1.5)
            for f in (0.25, 0.5, 0.75):
                xx = bay_x + 0.06 + (bx1 - bay_x - 0.12) * f
                if abs(f - 0.5) < 0.01:
                    u.line(((X(xx), Y(16.3)), (X(xx), Y(19.98))), fill=(214, 166, 84, 230), width=1.8)
                else:
                    # 半格短棂形成步步锦台阶纹
                    u.line(((X(xx), Y(16.3)), (X(xx), Y(17.5))), fill=(196, 148, 72, 185), width=1.2)
                    u.line(((X(xx), Y(18.8)), (X(xx), Y(19.98))), fill=(196, 148, 72, 185), width=1.2)
            for yy in (17.1, 18.2, 19.3):
                u.line(((X(bay_x + 0.06), Y(yy)), (X(bx1 - 0.06), Y(yy))), fill=(204, 156, 78, 205), width=1.3)
            # 裙板描金框（每扇一枚双框宝相方心）
            u.rect((X(bay_x), Y(20.22), X(bx1), Y(21.18)), fill=(126, 34, 30, 255))
            u.rrect((X(bay_x + 0.12), Y(20.34), X(bx1 - 0.12), Y(21.06)), 2, outline=(218, 168, 84, 220), width=1.4)
            u.rrect((X(bay_x + 0.24), Y(20.46), X(bx1 - 0.24), Y(20.94)), 2, outline=(196, 148, 72, 160), width=1.0)
            bay_x += 1.78

    # 朱红圆柱列 + 白石覆盆柱础（柱脚在 rows 21 # 墙格）
    for ctx in col_xs:
        draw_red_pillar(ctx, 15.95, 21.48, with_base=True)

    # 台基下段：白石须弥座（上枭/束腰/下枭三层线脚，画在 # 墙格 rows 21–22，宽石缝不做密集刻度）
    for side_l, side_r in ((20.0, 29.0), (35.0, 45.0)):
        u.rect((X(side_l), Y(21.30), X(side_r), Y(21.52)), fill=(214, 210, 196, 255))  # 上压面石
        u.line(((X(side_l), Y(21.32)), (X(side_r), Y(21.32))), fill=(248, 244, 230, 220), width=2)
        u.rect((X(side_l), Y(21.52), X(side_r), Y(21.72)), fill=(176, 172, 158, 255))  # 上枭线脚
        u.rect((X(side_l), Y(21.72), X(side_r), Y(22.36)), fill=(196, 192, 178, 255))  # 束腰
        u.rect((X(side_l), Y(22.36), X(side_r), Y(22.56)), fill=(168, 164, 150, 255))  # 下枭
        u.rect((X(side_l), Y(22.56), X(side_r), Y(22.98)), fill=(206, 202, 188, 255))  # 圭角底盘
        u.line(((X(side_l), Y(21.72)), (X(side_r), Y(21.72))), fill=(232, 228, 214, 200), width=1.5)
        u.line(((X(side_l), Y(22.36)), (X(side_r), Y(22.36))), fill=(226, 222, 208, 180), width=1.5)
        u.line(((X(side_l), Y(22.56)), (X(side_r), Y(22.56))), fill=(110, 108, 98, 180), width=1.2)
        for bx in range(int(side_l) + 1, int(side_r), 2):
            u.line(((X(bx), Y(21.76)), (X(bx), Y(22.32))), fill=(140, 136, 124, 90), width=1.2)

    # 注意：内门两侧 col 29 / col 35 rows 21–22 的门垛与门洞衬底统一交给 draw_inner_gate_backdrop 按新门契约绘制，
    # 此处不再画旧的 24px 白石门框梃（消除三套叠压框）。

    down = u.finish()  # LW × LH 源 px
    full_layer = base_copy.copy()
    full_layer.alpha_composite(down, (LX, LY))
    out = Image.composite(full_layer, img, allow)
    img.paste(out, (0, 0))
    # 殿内前廊地面不再烘檐影：投影唯一真值在 kunning_ground.paint_shadows（内殿开间在 NO_SHADOW_RECTS 里），
    # 室内进深压暗由 draw_inner_hall_interior 统一画。


# ------------------------------------------------------------------ 东西回廊廊檐与朱红柱意象（画在 # 墙格内/边，不挡 m 路）
# ------------------------------------------------------------------ 东西回廊廊檐与朱红柱（画在 # 墙格内，不挡 m 路）
def draw_gallery_colonnade(img: Image.Image, walls: set[tuple[int, int]]) -> None:
    """内廊檐口窄黛瓦檐 + 汉白玉方础覆盆柱础上的朱红圆柱（画在廊内侧 # 墙格内，不挡 m 路，无透底红块）。"""
    lay = Image.new("RGBA", img.size, (0, 0, 0, 0))
    lc = LayerCanvas(lay, scale=1.0)
    for col, side in ((20, 1), (44, -1)):
        for r in range(22, 61):
            if 36 <= r <= 43 or (col, r) not in walls:
                continue
            x, y = col * S, r * S
            # 廊檐瓦顶由 courtyard_walls 的整墙带统一居中绘制，这里只在朝 m 回廊一侧画一道柔和檐影与柱列
            ex_edge = (x + S - 14) if side == 1 else (x + 14)
            lc.line([(ex_edge, y), (ex_edge, y + S)], fill=(18, 26, 32, 55), width=2)

        for r in range(23, 60, 3):
            if 36 <= r <= 44 or (col, r) not in walls:
                continue
            x, y = col * S, r * S
            base_cx = (x + S - 13) if side == 1 else (x + 13)
            foot_y = y + 38.0
            # 柱础柔影（独立小层高斯模糊再贴，不写进 lay 的实心柱）
            sh_lay = Image.new("RGBA", lay.size, (0, 0, 0, 0))
            ImageDraw.Draw(sh_lay).ellipse((base_cx - 11, foot_y - 2, base_cx + 11, foot_y + 6), fill=(12, 18, 22, 85))
            lay.alpha_composite(sh_lay.filter(ImageFilter.GaussianBlur(2)))
            lc = LayerCanvas(lay, scale=1.0)
            # 汉白玉方柱础 + 覆盆石鼓
            lc.rect((base_cx - 10, foot_y - 2, base_cx + 10, foot_y + 5), fill=rgba((182, 178, 164)), outline=rgba((104, 102, 94)), width=1)
            lc.ellipse((base_cx - 8.5, foot_y - 10, base_cx + 8.5, foot_y - 1), fill=rgba((220, 216, 202)), outline=rgba((110, 108, 98)), width=1)
            # 朱红圆柱身（纯色实心绘制，保证 alpha=255）
            top_y = foot_y - 54
            lc.rect((base_cx - 6.5, top_y, base_cx + 6.5, foot_y - 8), fill=rgba((186, 52, 38)))
            lc.rect((base_cx - 6.0, top_y, base_cx - 1.5, foot_y - 8), fill=rgba((228, 88, 62)))
            lc.rect((base_cx + 3.5, top_y, base_cx + 6.5, foot_y - 8), fill=rgba((114, 26, 22)))
            # 柱顶雀替与描金箍
            lc.rect((base_cx - 7.5, top_y - 3, base_cx + 7.5, top_y + 1), fill=rgba((224, 176, 88)), outline=rgba((108, 72, 24)), width=1)
            lc.rect((base_cx - 10, top_y - 9, base_cx + 10, top_y - 3), fill=rgba((48, 92, 88)), outline=rgba((212, 168, 88)), width=1)
    img.alpha_composite(lay)


def draw_gallery_edges(img: Image.Image, terrain: list[str], walls: set[tuple[int, int]]) -> None:
    """东西回廊（cols 21–23 / 41–43 的 m 格）可读性三件套（批次 C6）：墙脚檐下暗带 + 靠院落汉白玉压边石 + 柱影。

    画法契约：
      * 暗带只画在回廊格内：西回廊 col 21 西缘 / 东回廊 col 43 东缘，宽 9 源 px、最深约 28%（阶梯渐变）；
      * 压边石只画在回廊格内：西回廊 col 23 东缘 / 东回廊 col 41 西缘，宽 5 源 px 的汉白玉条（不是栏杆/墙）；
      * 柱影从 col 20 / col 44 墙格里的柱脚向回廊格内投约 16×14 源 px 的软影；
      * 三者都不出回廊格，不碰院落格（kunning_ground 的宫墙投影在回廊靠墙 9 源 px 内已淡出到 0）。
    """
    lay = Image.new("RGBA", img.size, (0, 0, 0, 0))
    raw = ImageDraw.Draw(lay, "RGBA")
    for r in range(ROWS):
        for c in range(COLS):
            if terrain[r][c] != "m" or (c, r) in walls:
                continue
            x, y = c * S, r * S
            west_side = c < COLS // 2
            # 1) 墙脚檐下暗带（靠墙一侧 9 源 px 阶梯渐变，最深约 28%）
            for depth in (9, 7, 5, 3):
                bx0 = x if west_side else x + S - depth
                raw.rectangle((bx0, y, bx0 + depth - 1, y + S - 1), fill=(10, 16, 20, 20))
            # 2) 靠院落一缘 5 源 px 汉白玉压边石（只画在最靠院落的那一列）
            if (west_side and c == 23) or (not west_side and c == 41):
                ex0 = x + S - 5 if west_side else x
                raw.rectangle((ex0, y, ex0 + 4, y + S - 1), fill=(206, 202, 188, 255))
                hx = ex0 + 3 if west_side else ex0 + 1
                raw.line((hx, y, hx, y + S - 1), fill=(246, 242, 228, 255), width=1)
                dx = ex0 if west_side else ex0 + 4
                raw.line((dx, y, dx, y + S - 1), fill=(112, 110, 100, 255), width=1)
    img.alpha_composite(lay)
    # 3) 柱影：从墙格里的柱脚向回廊格内投软影（柱子在 draw_gallery_colonnade 里画，影先落）
    for col, side in ((20, 1), (44, -1)):
        for r in range(23, 60, 3):
            if 36 <= r <= 44 or terrain[r][col + side] != "m":
                continue
            foot_y = r * S + 38.0
            gx = (col + side) * S
            x0 = gx - 2 if side == 1 else gx - 18
            sh = Image.new("RGBA", (20 + 12, 14 + 12), (0, 0, 0, 0))
            ImageDraw.Draw(sh).ellipse((6, 6, 6 + 20, 6 + 14), fill=(12, 18, 22, 62))
            img.alpha_composite(sh.filter(ImageFilter.GaussianBlur(3)), (int(x0) - 6, int(foot_y) - 7 - 6))


def draw_square_tree_pits(img: Image.Image, props: list[dict]) -> None:
    """5 棵树根底画方形汉白玉围边树池（深褐泥土 + 外框宽 ~1.6 格、深 ~1.1 格、厚 6 源 px 直角白石边，方角不圆肥）。"""
    sh_lay = Image.new("RGBA", img.size, (0, 0, 0, 0))
    sd = ImageDraw.Draw(sh_lay)
    lay = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    for p in props:
        if p["name"] not in ("tree-bloom", "tree-bare"):
            continue
        c, r = p["at"]
        x_src, y_src = (c + 0.5) * S, (r + 1) * S
        w_box, h_box = 1.75 * S, 1.15 * S
        cx, cy = x_src, y_src - 13.0
        x0, y0, x1, y1 = cx - w_box / 2, cy - h_box / 2, cx + w_box / 2, cy + h_box / 2
        sd.rectangle((x0 + 2, y0 + 3, x1 + 2, y1 + 3), fill=(18, 14, 10, 80))
        # 外框石材与内圈泥土（全部 alpha=255 顺序覆盖，无透明洞）
        d.rectangle((x0, y0, x1, y1), fill=(118, 114, 104, 255))
        rim = 6
        d.rectangle((x0 + rim, y0 + rim, x1 - rim, y1 - rim), fill=(58, 40, 28, 255))
        rng_t = rng_for(SEED, 771, c, r)
        for _ in range(85):
            tx = rng_t.uniform(x0 + rim + 1, x1 - rim - 1)
            ty = rng_t.uniform(y0 + rim + 1, y1 - rim - 1)
            col = rng_t.choice([(74, 54, 38, 255), (46, 32, 22, 255), (86, 64, 44, 255)])
            d.ellipse((tx - 1.2, ty - 0.8, tx + 1.2, ty + 0.8), fill=col)
        # 四边白石条（顶亮底暗 + 方角柱头石）
        stone, stone_hi, stone_lo = (212, 208, 194, 255), (246, 242, 228, 255), (172, 168, 154, 255)
        d.rectangle((x0, y0, x1, y0 + rim - 1), fill=stone)
        d.line((x0, y0 + 1, x1, y0 + 1), fill=stone_hi, width=1)
        d.rectangle((x0, y1 - rim, x1, y1 - 1), fill=stone)
        d.line((x0, y1 - 1, x1, y1 - 1), fill=stone_lo, width=1)
        d.rectangle((x0, y0, x0 + rim - 1, y1), fill=stone)
        d.line((x0 + 1, y0, x0 + 1, y1), fill=stone_hi, width=1)
        d.rectangle((x1 - rim, y0, x1, y1), fill=stone)
        d.line((x1 - 1, y0, x1 - 1, y1), fill=stone_lo, width=1)
        for ccx, ccy in ((x0, y0), (x1 - 8, y0), (x0, y1 - 8), (x1 - 8, y1 - 8)):
            d.rectangle((ccx, ccy, ccx + 8, ccy + 8), fill=(224, 220, 206, 255), outline=(112, 110, 100, 255), width=1)
    img.alpha_composite(sh_lay.filter(ImageFilter.GaussianBlur(2)))
    img.alpha_composite(lay)


def _draw_vestibule_opening(img: Image.Image, x0: float, x1: float, y_top: float, y_bot: float, carpet_ratio: float = 0.46) -> None:
    """门洞内前室柔暗纵深：透视收分暗红地毯中轴 + 深青灰石板两侧 + 柔化边界（像真的门洞进深，不是灰红灰三色旗）。"""
    w = int(round(x1 - x0))
    h = int(round(y_bot - y_top))
    if w <= 4 or h <= 4:
        return
    SS = 2
    lay = Image.new("RGBA", (w * SS, h * SS), (0, 0, 0, 0))
    d_raw = ImageDraw.Draw(lay)
    lc_v = LayerCanvas(lay, scale=float(SS))
    for yy in range(h * SS):
        t = yy / float(h * SS - 1)          # 0 深处(北/上) → 1 门槛(下)
        # 地毯宽度向深处微收（透视）
        ratio = carpet_ratio * (0.78 + 0.22 * t)
        cw = w * SS * ratio
        cx0 = (w * SS - cw) / 2.0
        c_side = mix3((34, 20, 20), (64, 34, 32), t ** 1.1)
        c_mid = mix3((54, 18, 20), (98, 28, 28), t ** 0.9)
        d_raw.line((0, yy, int(cx0), yy), fill=c_side + (255,), width=1)
        d_raw.line((int(cx0 + cw), yy, w * SS, yy), fill=c_side + (255,), width=1)
        d_raw.line((int(cx0), yy, int(cx0 + cw), yy), fill=c_mid + (255,), width=1)
        # 地毯两侧细金线（纵向透视，不画横缝）
        lc_v.point(((cx0 / SS), (yy / SS)), (146, 102, 48, 120))
        lc_v.point((((cx0 + cw - 1) / SS), (yy / SS)), (146, 102, 48, 120))
    # 顶部深檐柔暗
    for i in range(min(16, h * SS // 4)):
        a = int(150 * (1 - i / 16) ** 1.4)
        lc_v.line([(0, i / SS), (w, i / SS)], fill=(8, 6, 10, a), width=1.0)
    down = lay.resize((w, h), Image.LANCZOS)
    # 左右边缘各 4px 横向羽化，避免像贴上去的黑纸条
    mask = Image.new("L", (w, h), 255)
    md = ImageDraw.Draw(mask)
    for k in range(4):
        v = int(255 * (k + 1) / 4)
        md.line((k, 0, k, h), fill=v)
        md.line((w - 1 - k, 0, w - 1 - k, h), fill=v)
    down.putalpha(mask)
    img.alpha_composite(down, (int(round(x0)), int(round(y_top))))


def _draw_stone_sill(d: ImageDraw.ImageDraw, x0: float, x1: float, y0: float, y1: float) -> None:
    """一条横向平直汉白玉门槛石压边（顶高光 + 石面 + 前立面倒角 + 底线），无砖缝刻度。"""
    d.rectangle((x0, y0, x1, y1), fill=rgba((204, 200, 186)), outline=rgba((104, 102, 92)), width=1)
    d.rectangle((x0 + 1, y0 + 1, x1 - 1, y1 - 4), fill=rgba((224, 220, 206)))
    d.line((x0 + 1, y0 + 1, x1 - 1, y0 + 1), fill=rgba((250, 246, 232)), width=1)
    d.line((x0 + 1, y1 - 2, x1 - 1, y1 - 2), fill=rgba((160, 156, 142), 200), width=1)


def _draw_red_pier_box(d: ImageDraw.ImageDraw, x0: float, x1: float, y_top: float, y_bot: float, plinth_h: float = 14.0) -> None:
    """收在 # 碰撞格内的朱红门垛墙身 + 白石须弥座墙根（画在底图层，仅用于永久 # 墙格）。"""
    d.rectangle((x0, y_top, x1, y_bot), fill=rgba((152, 46, 36)))
    d.rectangle((x0 + 2, y_top, x0 + 7, y_bot - plinth_h), fill=rgba((192, 68, 52)))
    d.rectangle((x1 - 7, y_top, x1 - 1, y_bot - plinth_h), fill=rgba((112, 28, 24)))
    py0 = y_bot - plinth_h
    d.rectangle((x0, py0 + 3, x1, y_bot), fill=rgba((196, 192, 178)))
    d.rectangle((x0, py0, x1, py0 + 4), fill=rgba((216, 212, 198)))
    d.line((x0, py0 + 4, x1, py0 + 4), fill=rgba((116, 112, 102)), width=1)
    d.line((x0 + 1, py0 + 1, x1 - 1, py0 + 1), fill=rgba((248, 244, 230)), width=1)



def draw_inner_gate_backdrop(img: Image.Image, gates: dict, walls: set[tuple[int, int]]) -> None:
    """内门底景（统一契约）：cx=3120 设计 px、净门宽 264（x∈[2988,3252]）、thresholdY=2208（th_src=1104）、扇顶 1932（y_src 966）。

    门洞两侧墙垛严格落在永久 # 格 col 29 / col 35 的 rows 21–22，白石须弥座与两侧柱廊台基同一水平线对齐；
    运行时门柱/门楣由 impl-water-gates 绘制，底图不再画第三套框柱。
    """
    cells = gates["inner"]
    c_min, c_max = min(c for c, _ in cells), max(c for c, _ in cells)
    r_min, r_max = min(r for _, r in cells), max(r for _, r in cells)
    cx = ((c_min + c_max + 1) / 2.0) * S                   # 1560 源 px（设计 cx=3120）
    half_open_src = 66.0                                    # 132 源 px 净宽 = 264 设计 px
    x0, x1 = cx - half_open_src, cx + half_open_src         # 1494..1626
    th_src = (r_max + 1) * S                                # 1104

    lay0 = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d0 = LayerCanvas(lay0, scale=1.0)
    gx0, gx1 = c_min * S, (c_max + 1) * S
    gy0, gy1 = r_min * S, (r_max + 1) * S
    # 门格地面平整石面（消掉默认横砖缝；与侧台基下碱同色哑光，不出现白方块补丁）
    d0.rect((gx0, gy0, gx1, gy1), fill=rgba((172, 166, 152)))
    for pc in (c_min - 1, c_max + 1):
        if (pc, r_min) in walls and (pc, r_max) in walls:
            x = pc * S
            # 朱漆上段（对齐正殿侧间 y_tile 21.0–21.30）
            d0.rect((x, gy0, x + S, 21.30 * S), fill=rgba((146, 44, 34)))
            # 与正殿完全同一高度的白石须弥座（y_tile 21.30..22.98 六层线脚原样对齐）
            layers = [
                (21.30, 21.52, (214, 210, 196)),
                (21.52, 21.72, (176, 172, 158)),
                (21.72, 22.36, (196, 192, 178)),
                (22.36, 22.56, (168, 164, 150)),
                (22.56, 22.98, (206, 202, 188)),
            ]
            for y0t, y1t, col in layers:
                d0.rect((x, y0t * S, x + S, y1t * S), fill=rgba(col))
            d0.line([(x, 21.32 * S), (x + S, 21.32 * S)], fill=rgba((248, 244, 230), 210), width=1.5)
            d0.line([(x, 22.36 * S), (x + S, 22.36 * S)], fill=rgba((226, 222, 208), 170), width=1)
            d0.line([(x, 22.56 * S), (x + S, 22.56 * S)], fill=rgba((110, 108, 98), 170), width=1)
    img.alpha_composite(lay0)

    # 高门洞前室纵深：从 y_src 964（运行时门扇顶 966 上方）一直到白石门槛 th_src=1104
    _draw_vestibule_opening(img, x0, x1, 964.0, th_src, carpet_ratio=0.48)

    lay = Image.new("RGBA", img.size, (0, 0, 0, 0))
    lc = LayerCanvas(lay, scale=1.0)
    # 两侧贴地门枕平石（哑光、与地面衔接，不画凸起框柱）
    for jx0, jx1 in ((c_min * S, x0), (x1, (c_max + 1) * S)):
        d_rect = (jx0, th_src - 22, jx1, th_src)
        lc.rect(d_rect, fill=rgba((176, 170, 156)))
    # 直接给 LayerCanvas 画水平白石门槛（顶高光 + 石面 + 前倒角）
    sy0, sy1 = th_src - 4.0, th_src + 3.0
    lc.rect((x0 - 4, sy0, x1 + 4, sy1), fill=rgba((208, 204, 190)), outline=rgba((110, 108, 98)), width=1)
    lc.rect((x0 - 3, sy0 + 1, x1 + 3, sy1 - 3), fill=rgba((224, 220, 206)))
    lc.line([(x0 - 3, sy0 + 1), (x1 + 3, sy0 + 1)], fill=rgba((248, 244, 230)), width=1)
    # 门楣下沿柔暗过渡（被运行时门楣横梁覆盖衔接）
    for i in range(10):
        a = int(150 * (1 - i / 10) ** 1.4)
        lc.line([(x0 - 4, 954 + i), (x1 + 4, 954 + i)], fill=(16, 10, 12, a), width=1)
    img.alpha_composite(lay)


def draw_yangxin_gatehouse(img: Image.Image, gates: dict, walls: set[tuple[int, int]]) -> None:
    """养心殿偏门底景：读 gates['yangxin'] 实际门格（cols 55–57 row 18），cx=5424、thresholdY=1824、净宽 176、扇高 230。

    运行时门柱 cx±100（x=5323/5525）、门楣梁 y∈[1572,1594]（y_src 786..797）、门扇顶 y_src 797；底图画随墙门洞底衬，不刷大红块。
    """
    cells = gates["yangxin"]
    c_min, c_max = min(c for c, _ in cells), max(c for c, _ in cells)
    r_min, r_max = min(r for _, r in cells), max(r for _, r in cells)
    cx_design = ((c_min + c_max + 1) / 2.0) * 96.0          # 5424
    th_design = ((r_max + 1) * 96.0)                         # 1824
    cx = cx_design / 2.0                                     # 2712 源 px
    th_src = th_design / 2.0                                 # 912 源 px
    half_open_src = (176.0 / 2.0) / 2.0                      # 44 源 px（净宽 176 设计 px）
    x0, x1 = cx - half_open_src, cx + half_open_src          # 2668..2756

    # 1) 先把 row 18 门格整宽铺成平整灰石地面（消掉默认门槛横砖白缝）
    lay = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = LayerCanvas(lay, scale=1.0)
    gx0, gx1 = c_min * S, (c_max + 1) * S
    gy0, gy1 = r_min * S, (r_max + 1) * S
    # 门洞两侧门格边缘画与墙身一致的朱红门夹墙根 + 白石下碱（与相邻宫墙墙根同高连续，不再像两块灰补丁）
    ImageDraw.Draw(lay).rectangle((gx0, gy0, gx1, gy1), fill=rgba((146, 44, 34, 255)))
    for jx0, jx1 in ((gx0, x0), (x1, gx1)):
        if jx1 - jx0 > 1:
            d.rect((jx0, th_src - 10, jx1, gy1), fill=rgba((178, 174, 160)))
            d.line([(jx0, th_src - 10), (jx1, th_src - 10)], fill=rgba((232, 228, 214), 200), width=1)
    # 门洞下沿一条细石门槛线，两侧紧贴净门洞的地面保持原有 o 砖色，不出现两块白补丁

    # 2) 门楣衬底与深黛琉璃门帽：用 # 墙格遮罩绘制（只落在 rows 16–17 的 # 墙上，不碰任何非墙格，也不刷大红板）
    hood_c0, hood_c1 = c_min - 2, c_max + 2                  # cols 53..59
    cap_band = (772.0, 785.0)                               # 深黛琉璃檐帽
    lintel_band = (785.0, 798.0)                            # 朱红门楣衬底（衔接运行时 y_src 786..797 横梁）
    for pc in range(hood_c0, hood_c1 + 1):
        for rr in (r_min - 2, r_min - 1):                   # rows 16, 17 (# 墙格)
            if (pc, rr) not in walls:
                continue
            x, y = pc * S, rr * S
            for (by0, by1, col, hi) in (
                (cap_band[0], cap_band[1], rgba((44, 64, 74)), rgba((116, 140, 146))),
                (lintel_band[0], lintel_band[1], rgba((132, 36, 30)), rgba((226, 180, 92))),
            ):
                ty0, ty1 = max(y, by0), min(y + S, by1)
                if ty1 <= ty0:
                    continue
                if by0 == cap_band[0]:
                    d.rect((x, ty0, x + S, ty1), fill=col)
                    for sx in range(x + 3, x + S, 7):
                        yy_s = max(ty0 + 1, by0 + 1)
                        if yy_s < ty1 - 1:
                            d.line([(sx, yy_s), (sx, ty1 - 1)], fill=rgba((20, 32, 40), 120), width=1)
                    if ty0 <= by0 + 1:
                        d.line([(x, by0 + 1), (x + S, by0 + 1)], fill=hi, width=1)
                    d.line([(x, ty1 - 1), (x + S, ty1 - 1)], fill=rgba((20, 32, 40)), width=1)
                else:
                    d.rect((x, ty0, x + S, ty1), fill=col)
                    if ty0 <= by0 + 1:
                        d.line([(x, by0 + 1), (x + S, by0 + 1)], fill=hi, width=1)

    # 门洞两侧 # 墙格底部的低矮汉白玉门枕石（只画在 row 18 的 # 格下段 y_src th_src-14..th_src，平坦贴地不生硬）

    img.alpha_composite(lay)

    # 3) 中央净门洞前室纵深（顶对齐运行时门扇顶 y_src 797 下方，底到白石门槛 th_src=912）
    _draw_vestibule_opening(img, x0, x1, 798.0, th_src, carpet_ratio=0.48)

    # 4) 白石门槛（y_src ≈ th_src - 3 .. th_src + 4，即 thresholdY-6..thresholdY+8）
    sill_lay = Image.new("RGBA", img.size, (0, 0, 0, 0))
    ImageDraw.Draw(sill_lay).rectangle((x0 - 4, th_src - 6, x1 + 4, th_src + 2), fill=rgba((210, 206, 192, 255)), outline=rgba((110, 108, 98, 255)), width=1)
    ImageDraw.Draw(sill_lay).line((x0 - 3, th_src - 5, x1 + 3, th_src - 5), fill=rgba((248, 244, 230, 255)), width=1)
    img.alpha_composite(sill_lay)


def draw_moon_gates(img: Image.Image, gates: dict, walls: set[tuple[int, int]]) -> None:
    """东西月门：汉白玉圆环门框 + 洞内透景铺装（与两侧地面同材质、跨门洞连续）+ 内缘一圈门洞厚度软影。

    画法契约（批次 A1）：
      * 洞内不再画深色实心通道：左半洞取西邻地面格平移一格、右半洞取东邻地面格平移一格，
        砖缝/石板与两侧自然连续；中缝 8 源 px 交叉淡化（两侧各自镜像外推，不露出门槛石补丁）；
      * 门洞厚度软影只压内缘一圈（北侧略厚），最深 30%，洞心不压；
      * 保留汉白玉圆环、环向受光与内侧高光；
      * 不再画外圈椭圆柔影（会溢到两侧可走格；投影唯一真值在 kunning_ground.paint_shadows）。
    """
    for key in ("moonWest", "moonEast"):
        cells = gates[key]
        c0, c1 = min(c for c, _ in cells), max(c for c, _ in cells)
        r0, r1 = min(r for _, r in cells), max(r for _, r in cells)
        cx = ((c0 + c1 + 1) / 2.0) * S
        cy = ((r0 + r1 + 1) / 2.0) * S
        r_out, r_in = 68.0, 52.0
        SS = 3
        Rp = int(round(r_out)) + 8
        side = Rp * 2 * SS
        tile_im = Image.new("RGBA", (side, side), (0, 0, 0, 0))
        td = ImageDraw.Draw(tile_im, "RGBA")
        ccx = ccy = side / 2.0
        Rout = r_out * SS
        Rin = r_in * SS

        # 1) 外圆白石环（整圆）+ 环向受光：逐角度画环形扇区（Rin..Rout），光源左上
        td.ellipse((ccx - Rout, ccy - Rout, ccx + Rout, ccy + Rout), fill=rgba((206, 202, 188)))
        n_seg = 240
        for i in range(n_seg):
            a0 = 2 * math.pi * i / n_seg
            a1 = 2 * math.pi * (i + 1.04) / n_seg
            amid = (a0 + a1) * 0.5
            light = max(-1.0, min(1.0, math.cos(amid + math.pi * 0.75)))
            col = mix3((166, 162, 148), (238, 234, 220), (light + 1) / 2)
            pts = [
                (ccx + math.cos(a0) * Rin, ccy + math.sin(a0) * Rin),
                (ccx + math.cos(a0) * Rout, ccy + math.sin(a0) * Rout),
                (ccx + math.cos(a1) * Rout, ccy + math.sin(a1) * Rout),
                (ccx + math.cos(a1) * Rin, ccy + math.sin(a1) * Rin),
            ]
            td.polygon(pts, fill=col + (255,))

        # 2) 内外圈倒角描边（白圈内侧一圈高光 + 一圈暗线，立体感强）
        td.ellipse((ccx - Rout, ccy - Rout, ccx + Rout, ccy + Rout), outline=rgba((108, 106, 96)), width=SS)
        td.ellipse((ccx - Rin - SS, ccy - Rin - SS, ccx + Rin + SS, ccy + Rin + SS), outline=rgba((248, 244, 230), 215), width=SS)
        td.ellipse((ccx - Rin, ccy - Rin, ccx + Rin, ccy + Rin), outline=rgba((88, 86, 78)), width=SS)

        # 3) 洞内透景铺装（源 px）：左半洞 = 西邻格平移一格，右半洞 = 东邻格平移一格
        Ri = int(math.ceil(r_in))
        core_w = Ri * 2
        cx_i, cy_i = int(round(cx)), int(round(cy))
        left_src = img.crop((cx_i - Ri - S, cy_i - Ri, cx_i - S, cy_i + Ri))
        right_src = img.crop((cx_i + S, cy_i - Ri, cx_i + S + Ri, cy_i + Ri))
        core_l = Image.new("RGBA", (core_w, core_w), (0, 0, 0, 0))
        core_l.paste(left_src, (0, 0))
        core_l.paste(left_src.transpose(Image.FLIP_LEFT_RIGHT), (Ri, 0))
        core_r = Image.new("RGBA", (core_w, core_w), (0, 0, 0, 0))
        core_r.paste(right_src.transpose(Image.FLIP_LEFT_RIGHT), (0, 0))
        core_r.paste(right_src, (Ri, 0))
        bw = 4                                   # 中缝交叉淡化半宽（源 px）
        blend = Image.new("L", (core_w, core_w), 0)
        bdm = ImageDraw.Draw(blend)
        for j in range(core_w):
            t = (j - (Ri - bw)) / float(2 * bw)
            bdm.line((j, 0, j, core_w), fill=int(round(255 * max(0.0, min(1.0, t)))), width=1)
        core = Image.composite(core_r, core_l, blend)
        # One continuous threshold stone bridges the two floor materials at the gate center.
        threshold = Image.new("RGBA", (core_w, core_w), (0, 0, 0, 0))
        thd = ImageDraw.Draw(threshold, "RGBA")
        ty = int(core_w * 0.62)
        thd.rectangle((int(core_w * 0.12), ty, int(core_w * 0.88), ty + 9), fill=rgba((202, 198, 184), 215))
        thd.line((int(core_w * 0.14), ty + 1, int(core_w * 0.86), ty + 1), fill=rgba((242, 238, 222), 190), width=2)
        thd.line((int(core_w * 0.14), ty + 8, int(core_w * 0.86), ty + 8), fill=rgba((126, 122, 110), 130), width=1)
        core = Image.alpha_composite(core, threshold)
        disc = Image.new("L", (core_w, core_w), 0)
        ImageDraw.Draw(disc).ellipse((0, 0, core_w - 1, core_w - 1), fill=255)
        core.putalpha(disc)

        # 4) 门洞厚度软影：只压内缘一圈（北侧略厚），最深 30%，洞心不压
        sh = Image.new("L", (core_w, core_w), 0)
        sd = ImageDraw.Draw(sh)
        sd.ellipse((0, 0, core_w - 1, core_w - 1), fill=255)
        sd.ellipse((core_w * 0.15, core_w * 0.24, core_w * 0.85, core_w * 0.88), fill=0)
        sh = sh.filter(ImageFilter.GaussianBlur(5)).point(lambda v: int(v * 0.30))
        sh = Image.composite(sh, Image.new("L", (core_w, core_w), 0), disc)
        sh_lay = Image.new("RGBA", (core_w, core_w), (16, 20, 26, 0))
        sh_lay.putalpha(sh)
        core = Image.alpha_composite(core, sh_lay)

        # 5) 圆环挖洞（保留内侧暗线）后叠回底图：洞内铺装在下、圆环在上
        hole = Image.new("L", (side, side), 0)
        ImageDraw.Draw(hole).ellipse((ccx - Rin + SS, ccy - Rin + SS, ccx + Rin - SS, ccy + Rin - SS), fill=255)
        tile_im.paste((0, 0, 0, 0), (0, 0, side, side), hole)
        patch = Image.new("RGBA", (Rp * 2, Rp * 2), (0, 0, 0, 0))
        patch.alpha_composite(core, (Rp - Ri, Rp - Ri))
        patch.alpha_composite(tile_im.resize((Rp * 2, Rp * 2), Image.LANCZOS))
        img.alpha_composite(patch, (int(round(cx - Rp)), int(round(cy - Rp))))


def draw_south_return_gate(img: Image.Image, gates: dict, walls: set[tuple[int, int]]) -> None:
    """南门洞（返回慈宁宫，row 87 cols 31–33）：朱红门框立柱 + 深黛琉璃檐帽 + 深暗门洞 + 白石门槛 + 门外甬道。

    两侧原青花瓷花缸（[29,85]/[35,85]）正好分立门楼两侧不挡门；白石门槛在门洞深处暗部与门外石板甬道分界线上（不像拦腰横杠切黑洞）。
    """
    cells = gates["ciningDoor"]
    c0, c1 = min(c for c, _ in cells), max(c for c, _ in cells)
    r0 = min(r for _, r in cells)                         # 87
    x0, x1 = c0 * S, (c1 + 1) * S                         # 1488..1632
    y_row_top = r0 * S                                    # 4176

    # 先铺画布底边 rows 88–89 为与全局一致的暖灰青砖地面（门外宫巷地面，不留黑底）
    for rr in range(r0 + 1, int(math.ceil(img.height / S))):
        for cc in range(64):
            img.alpha_composite(A.ground_tile("o", cc, rr % ROWS, SEED), (cc * S, rr * S))

    lay = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(lay, "RGBA")

    # 1) 门洞深处暗部（门槛以北 y_src 4144..4184）：朱漆门壁柔暗纵深
    sill_y0 = y_row_top + 8                                # 4184（白石门槛顶线）
    dark_top = y_row_top - 54                              # 4122（门楣底，门洞深色段更高更显深邃）
    dw = int(x1 - x0)
    dh = int(sill_y0 - dark_top)
    din = Image.new("RGBA", (dw, dh), (0, 0, 0, 0))
    dd_in = ImageDraw.Draw(din, "RGBA")
    for yy in range(dh):
        t = yy / float(max(1, dh - 1))
        col = mix3((24, 14, 16), (62, 34, 32), t)
        dd_in.line((0, yy, dw, yy), fill=col + (255,), width=1)
    lay.alpha_composite(din, (int(x0), int(dark_top)))

    # 2) 白石门槛以南的门洞地面与门外甬道（y_src 4190 一直到画布底）：温润浅色青白石板路通向慈宁宫
    pass_top = sill_y0 + 6
    pass_bot = img.height - 2
    ph = pass_bot - pass_top
    pas = Image.new("RGBA", (dw, ph), (0, 0, 0, 0))
    dp = LayerCanvas(pas, scale=1.0)
    dp_raw = ImageDraw.Draw(pas)
    for yy in range(ph):
        t = yy / float(max(1, ph - 1))
        col = mix3((128, 120, 108), (158, 152, 138), min(1.0, t * 1.4))
        dp_raw.line((0, yy, dw, yy), fill=col + (255,), width=1)
    # 细密纵向与横向石板缝（与地面 o 砖尺度一致、柔和不刺眼）
    for yy in range(8, ph, 18):
        dp.line([(0, yy), (dw, yy)], fill=(96, 90, 80, 70), width=1)
        off = 12 if (yy // 18) % 2 else 0
        for gx in range(off, dw, 24):
            dp.line([(gx, yy), (gx, min(ph, yy + 18))], fill=(96, 90, 80, 60), width=1)
    lay.alpha_composite(pas, (int(x0), int(pass_top)))

    # 3) 朱红门框立柱（收在两花缸内侧：col 30 右部与 col 34 左部，x_src 1456..1482 / 1638..1664）
    left_post = (1456.0, 1482.0)
    right_post = (1638.0, 1664.0)
    py_top, py_bot = dark_top - 6, y_row_top + 44
    for lx0, lx1 in (left_post, right_post):
        d.rectangle((lx0 + 2, py_top + 2, lx1 + 2, py_bot + 2), fill=(14, 14, 18, 60))
        d.rectangle((lx0, py_top, lx1, py_bot), fill=rgba((160, 44, 34)))
        d.rectangle((lx0 + 3, py_top, lx0 + 9, py_bot - 16), fill=rgba((202, 68, 50)))
        d.rectangle((lx1 - 9, py_top, lx1 - 3, py_bot - 16), fill=rgba((108, 26, 22)))
        d.rectangle((lx0 - 1, py_top + 38, lx1 + 1, py_top + 42), fill=rgba((212, 166, 82)))
        # 白石柱础（落在 row 87 的 # 墙格范围内）
        d.rectangle((lx0 - 3, py_bot - 14, lx1 + 3, py_bot + 2), fill=rgba((196, 192, 178)), outline=rgba((112, 110, 100)), width=1)
        d.line((lx0 - 2, py_bot - 13, lx1 + 2, py_bot - 13), fill=rgba((242, 238, 224)), width=1)

    # 4) 深黛琉璃檐帽 + 朱红描金额枋（x_src 1440..1680，恰好收在两花缸内沿之间不被花盆压住！）
    ex0, ex1 = 1440.0, 1680.0
    ey0 = dark_top - 72                                    # 4072
    d.rectangle((ex0 + 2, ey0 + 6, ex1 + 2, dark_top), fill=(12, 12, 16, 65))
    for yy in range(int(ey0), int(ey0 + 32)):
        t = (yy - ey0) / 32.0
        col = mix3((54, 78, 90), (32, 50, 62), t)
        d.line((ex0, yy, ex1, yy), fill=col + (255,), width=1)
    for sx in range(int(ex0) + 4, int(ex1), 8):
        d.line((sx, ey0 + 2, sx, ey0 + 30), fill=rgba((20, 34, 44), 120), width=1)
    d.line((ex0, ey0 + 2, ex1, ey0 + 2), fill=rgba((124, 150, 156), 180), width=1)
    d.rectangle((ex0 - 2, ey0 + 31, ex1 + 2, ey0 + 35), fill=rgba((26, 42, 52)), outline=rgba((16, 26, 34)), width=1)
    bt, bb = ey0 + 35, dark_top
    d.rectangle((ex0 + 4, bt, ex1 - 4, bb), fill=rgba((142, 38, 30)))
    d.line((ex0 + 5, bt + 2, ex1 - 5, bt + 2), fill=rgba((228, 184, 94)), width=1)
    d.line((ex0 + 5, bb - 2, ex1 - 5, bb - 2), fill=rgba((228, 184, 94)), width=1)
    for bx in range(int(ex0) + 16, int(ex1) - 30, 26):
        d.rectangle((bx, bt + 7, bx + 16, bb - 7), fill=rgba((38, 86, 92)))
        d.ellipse((bx + 5, bt + 9, bx + 11, bb - 9), fill=rgba((220, 176, 90)))

    # 5) 门槛上方柔暗过渡 + 白石门槛（y_src 4184..4190，温润白石不刺眼）
    for i in range(5):
        a = int(70 * (1 - i / 5) ** 1.4)
        d.line((x0, sill_y0 - 5 + i, x1, sill_y0 - 5 + i), fill=(12, 8, 10, a), width=1)
    _draw_stone_sill(d, x0 - 2, x1 + 2, sill_y0, sill_y0 + 6)

    img.alpha_composite(lay)


def draw_outer_gatehouse(img: Image.Image, gates: dict, walls: set[tuple[int, int]]) -> None:
    """外门（row 61 cols 31–33，常开 `=`）：门楼檐 + 门楣 + 向内敞开贴门梃的朱漆金钉双扇门 + 门枕石 + 白石门槛。

    画法契约（批次 C4）：
      * 门楼檐与门楣只画在 row 61 内的 y 2928..2953（cols 30–34），绝不占 row 60 的可走格；
      * 两扇门向内敞开贴在门梃上（各 13 源 px 宽的朱漆门扇 + 金钉），门洞中间保持通透可走；
      * 两侧 # 墙格内画汉白玉门枕石；门槛只留南侧一道白石（北侧那道上移成门楼檐）。
    """
    og = gates.get("outerGate") or []
    if not og:
        return
    oc0, oc1 = min(c for c, _ in og), max(c for c, _ in og)
    orow = og[0][1]
    gx0, gx1 = oc0 * S, (oc1 + 1) * S
    gy0, gy1 = orow * S, (orow + 1) * S
    lay = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(lay, "RGBA")
    # 门洞地面做温润浅色青石平铺（覆盖默认 threshold_stone_tile 条纹）
    d.rectangle((gx0, gy0, gx1 - 1, gy1 - 1), fill=rgba((184, 180, 166)))
    d.line((gx0, gy0 + S // 2, gx1, gy0 + S // 2), fill=rgba((150, 146, 132), 110), width=1)
    # 门楼檐（深黛琉璃檐口 + 瓦垄），只占 row 61 顶部 15 源 px
    ex0, ex1 = (oc0 - 1) * S, (oc1 + 2) * S
    ey0, ey1 = gy0, gy0 + 15
    for yy in range(int(ey0), int(ey1)):
        t = (yy - ey0) / float(ey1 - ey0)
        d.line((ex0, yy, ex1, yy), fill=mix3((58, 82, 94), (30, 46, 58), t) + (255,), width=1)
    for sx in range(int(ex0) + 3, int(ex1), 7):
        d.line((sx, ey0 + 2, sx, ey1 - 2), fill=rgba((18, 30, 40), 140), width=1)
    d.line((ex0, ey0 + 1, ex1, ey0 + 1), fill=rgba((126, 152, 158), 190), width=1)
    d.rectangle((ex0 - 1, ey1 - 2, ex1 + 1, ey1 + 1), fill=rgba((22, 36, 46)), outline=rgba((14, 24, 32)), width=1)
    # 门楣（朱红额枋 + 上下描金线 + 金钉），y 2944..2953
    ly0, ly1 = ey1 + 1, gy0 + 25
    d.rectangle((ex0 + 6, ly0, ex1 - 6, ly1), fill=rgba((146, 40, 32)))
    d.line((ex0 + 7, ly0 + 1, ex1 - 7, ly0 + 1), fill=rgba((228, 184, 94)), width=1)
    d.line((ex0 + 7, ly1 - 1, ex1 - 7, ly1 - 1), fill=rgba((228, 184, 94)), width=1)
    for bx in range(int(ex0) + 20, int(ex1) - 16, 26):
        d.ellipse((bx, ly0 + 3, bx + 4, ly0 + 7), fill=rgba((226, 180, 92)))
    for i in range(4):                                  # 门楣下沿柔暗过渡
        a = int(80 * (1 - i / 4) ** 1.4)
        d.line((gx0, ly1 + 1 + i, gx1, ly1 + 1 + i), fill=(12, 8, 10, a), width=1)
    # Warm brick backing keeps the opening visually connected between lintel and sill.
    brick_y0, brick_y1 = ly1 + 5, gy1 - 10
    d.rectangle((gx0 + 14, brick_y0, gx1 - 15, brick_y1), fill=rgba((132, 72, 48), 230))
    for yy in range(brick_y0 + 8, brick_y1, 10):
        d.line((gx0 + 15, yy, gx1 - 16, yy), fill=rgba((178, 106, 68), 115), width=1)
    d.rectangle((gx0 + 14, brick_y0, gx0 + 18, brick_y1), fill=rgba((66, 36, 34), 90))
    d.rectangle((gx1 - 19, brick_y0, gx1 - 15, brick_y1), fill=rgba((66, 36, 34), 90))
    # 向内敞开贴门梃的朱漆金钉双扇门（各 13 源 px 宽，门洞中间保持通透）
    for lx0, lx1 in ((gx0, gx0 + 13), (gx1 - 13, gx1)):
        d.rectangle((lx0, ly1 + 1, lx1 - 1, gy1 - 8), fill=rgba((158, 44, 34)), outline=rgba((96, 24, 20)), width=1)
        d.rectangle((lx0 + 2, ly1 + 2, lx0 + 5, gy1 - 9), fill=rgba((204, 70, 52)))
        for k in range(3):
            sy = ly1 + 4 + k * 5
            d.ellipse((lx0 + 6, sy, lx0 + 10, sy + 4), fill=rgba((228, 182, 92)))
    # 两侧 # 墙格内汉白玉门枕石（只画在 # 格内）
    for pc in (oc0 - 1, oc1 + 1):
        if (pc, orow) in walls:
            px0 = (pc + 1) * S - 16 if pc == oc0 - 1 else pc * S + 4
            d.rectangle((px0, gy0 + 24, px0 + 12, gy1 - 2), fill=rgba((212, 208, 194)), outline=rgba((118, 114, 104)), width=1)
            d.line((px0 + 1, gy0 + 26, px0 + 1, gy1 - 4), fill=rgba((248, 244, 230)), width=1)
    # 南侧白石门槛（北侧那道已上移成门楼檐）
    _draw_stone_sill(d, gx0 - 2, gx1 + 2, gy1 - 7, gy1 - 2)
    img.alpha_composite(lay)


def draw_inner_hall_interior(img: Image.Image, gates: dict, walls: set[tuple[int, int]]) -> None:
    """内殿室内（rows 16–20，cols 30–34 红毯 + cols 29/35 廊下石板）：门槛 + 北侧进深压暗 + 地砖织纹 + 红毯金边。

    画法契约（批次 C4）：
      * 重画 rows 16–20 cols 30–34 的红毯，盖掉内门前室原本从 y 964 起的那段暗口（前室纵深只留在 y 1008 以下）；
      * 红毯带细菱格织纹与左右各 5 源 px 描金边；
      * 北侧（row 16 起 1.6 格高）做进深压暗渐变（最深约 34%），越往南越亮；
      * 门槛 = 一道汉白玉门槛石压在 y 1000..1008（内殿与内门前室的分界）。
    """
    ig = gates.get("inner") or []
    if not ig:
        return
    c0, c1 = min(c for c, _ in ig), max(c for c, _ in ig)      # 30..34
    x0, x1 = c0 * S, (c1 + 1) * S
    y0, y1 = 16 * S, 21 * S
    w, h = x1 - x0, y1 - y0
    # 1) 红毯底 + 细菱格织纹 + 描金边
    carpet = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    cr = ImageDraw.Draw(carpet)
    for yy in range(h):
        cr.line((0, yy, w - 1, yy), fill=mix3((118, 28, 30), (150, 38, 36), yy / float(h - 1)) + (255,), width=1)
    cd = LayerCanvas(carpet, scale=1.0)
    for k in range(-h, w, 12):
        cd.line([(k, 0), (k + h, h)], fill=(86, 16, 18, 70), width=1)
        cd.line([(k + h, 0), (k, h)], fill=(86, 16, 18, 70), width=1)
    for ex in (0, w - 5):
        cd.rect((ex, 0, ex + 4, h - 1), fill=(196, 152, 80, 235))
        cd.line([(ex + 2, 0), (ex + 2, h - 1)], fill=(238, 198, 112, 220), width=1)
    img.alpha_composite(carpet, (x0, y0))
    # 2) 北侧进深压暗（盖住整个内殿开间 cols 29–35）
    bx0, bx1 = (c0 - 1) * S, (c1 + 2) * S
    sh = Image.new("RGBA", (bx1 - bx0, h), (0, 0, 0, 0))
    sd = ImageDraw.Draw(sh)
    n = int(S * 1.6)
    for i in range(n):
        sd.line((0, i, bx1 - bx0 - 1, i), fill=(20, 8, 10, int(88 * (1 - i / float(n)) ** 1.5)), width=1)
    img.alpha_composite(sh, (bx0, y0))
    # 3) 内殿门槛（汉白玉门槛石，压在 y 1000..1008）
    lay = Image.new("RGBA", img.size, (0, 0, 0, 0))
    _draw_stone_sill(ImageDraw.Draw(lay, "RGBA"), x0 - 2, x1 + 2, y1 - 8, y1 - 1)
    img.alpha_composite(lay)


def draw_gate_thresholds(img: Image.Image, gates: dict, walls: set[tuple[int, int]], terrain: list[str] | None = None) -> None:
    """宫门与过道门槛总入口：外门规整平石门槛；内门、偏门、月门、南返回门各自由专用函数绘制，绝不叠重复框。"""
    # 内门、偏门、月门、南返回门专用底景
    draw_inner_gate_backdrop(img, gates, walls)
    draw_inner_hall_interior(img, gates, walls)
    draw_yangxin_gatehouse(img, gates, walls)
    draw_moon_gates(img, gates, walls)
    draw_south_return_gate(img, gates, walls)

    # 外门 outerGate（row 61 cols 31–33）：门楼檐 + 门楣 + 向内敞开贴门梃的朱漆金钉双扇门 + 门枕石 + 白石门槛
    draw_outer_gatehouse(img, gates, walls)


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
    d_bg = ImageDraw.Draw(img, "RGBA")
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
                # 正殿前廊 row 16–20 两侧 col 29/35 用横向宽石板暖灰铺地（与地面连成一片，不做竖砖柱感）
                tile = portico_floor_tile(c, r) if (16 <= r <= 20 and c in (29, 35)) else marble_tile(c, r)
            elif t == "m":
                tile = kunning_gallery_tile(c, r)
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
                    dd.rectangle((x + 2, y, x + 4, y + S), fill=rgba((196, 152, 80), 150))
                if c == 34:
                    dd.rectangle((x + S - 5, y, x + S - 3, y + S), fill=rgba((196, 152, 80), 150))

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
    draw_imperial_way_curbs(img, terrain, {tuple(x) for g in gates.values() for x in g})

    # [HOOK-GROUND] 分区地面材质 / 贴地装饰（tools/kunning_ground.py；模块缺席时保留上面 2026-12-30 原地面）。
    # ctx 是只读快照字典：地面/水面钩子只读不写；投影钩子所需的屋面分类在第 5 步之后再补进同一个字典。
    hook_ctx: dict = {
        "rows": rows, "terrain": terrain, "walls": walls, "water": water, "grass_cells": grass_cells,
        "gates": gates, "points": points, "props": props, "zones": zones,
        "S": S, "COLS": COLS, "ROWS": ROWS, "P": P, "A": A,
    }
    if GROUND is not None:
        GROUND.paint_ground(img, hook_ctx)

    # 4) 水面（东西两莲池）与御桥桥面
    if GROUND is not None:
        # [HOOK-GROUND] 水面 / 岸影 / 倒影由 kunning_ground.paint_water 负责（御桥仍由下面统一绘制）。
        GROUND.paint_water(img, hook_ctx)
    elif water:
        wc0 = min(c for c, _ in water); wc1 = max(c for c, _ in water)
        wr0 = min(r for _, r in water); wr1 = max(r for _, r in water)
        x0, y0, x1, y1 = (wc0 - 3) * S, (wr0 - 3) * S, (wc1 + 4) * S, (wr1 + 4) * S
        sub = Image.new("RGBA", (x1 - x0, y1 - y0), (0, 0, 0, 0))
        A.draw_water_region(sub, water, S, origin=(-x0, -y0), seed=29)
        A.draw_bank_edges(sub, water, S, origin=(-x0, -y0), seed=29)
        img.alpha_composite(sub, (x0, y0))
    draw_imperial_bridge(img, terrain, water)
    draw_square_tree_pits(img, props)
    draw_flowerbed_curbs(img, terrain)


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
        # 东外圈屋面 + 东南角（批次 A3：cols 59–60 × rows 73–86 并入东外圈屋面连成一片，只留 col 58 一格墙带）
        ((59, 19, 63, 86), {"seed_off": 16,
                            "cells": {(cc, rr) for cc in range(61, 64) for rr in range(19, 73)}
                                     | {(cc, rr) for cc in range(59, 64) for rr in range(73, 87)}}),
        ((7, 84, 28, 86), {"facing": "north", "seed_off": 17}),
        ((36, 84, 57, 86), {"facing": "north", "seed_off": 18}),
    ]
    roof_block_cells: set[tuple[int, int]] = set()
    for rect, opts in roof_specs:
        cells = opts.get("cells") or {(cc, rr) for cc in range(rect[0], rect[2] + 1) for rr in range(rect[1], rect[3] + 1)}
        for cell in cells:
            assert cell in walls, f"roof block cell {cell} must be # wall"
            roof_block_cells.add(cell)

    # 配殿屋面与外围廊先画（天沟稍后压缝）
    for rect, opts in roof_specs:
        draw_slate_roof_block(img, rect, **opts)

    # 天沟/火巷：北侧 rows 0–18 两翼剩余 # 格（不在配殿屋面块内）
    # 天沟火巷仅指屋面群之间的窄长火巷通道（两屋面块相对夹出的 2 格宽巷道），
    # 排除外围边界墙、主殿墙与 rows 17–18 的横向宫墙（这些必须画朱红宫墙+深黛墙帽，不能画成天沟灰槽）。
    old_lane_candidates = {
        (c, r) for (c, r) in walls
        if r <= 18 and (c <= 19 or c >= 45) and (c, r) not in roof_block_cells
    }
    lane_cells = set()
    for (lc_c, lr_r) in old_lane_candidates:
        if lr_r == 0 or lr_r >= 17 or lc_c in (0, 19, 44, 63):
            continue
        has_roof_lr = ((lc_c - 1, lr_r) in roof_block_cells or (lc_c - 2, lr_r) in roof_block_cells) and (
            (lc_c + 1, lr_r) in roof_block_cells or (lc_c + 2, lr_r) in roof_block_cells
        )
        has_roof_ud = ((lc_c, lr_r - 1) in roof_block_cells or (lc_c, lr_r - 2) in roof_block_cells) and (
            (lc_c, lr_r + 1) in roof_block_cells or (lc_c, lr_r + 2) in roof_block_cells
        )
        if has_roof_lr or has_roof_ud:
            lane_cells.add((lc_c, lr_r))
    draw_skywell_lanes(img, lane_cells, roof_block_cells, walls)

    # 正殿金琉璃重檐大屋顶（覆盖其屋面/立面 # 格，并向两侧天沟微挑飞檐）
    inner_gate_set = set(gates["inner"])
    draw_kunning_main_hall(img, walls, inner_gate_set)

    # 养心殿偏门周边仍画连续宫墙，专用偏门门脸底景在 draw_yangxin_gatehouse 中按 # 墙格遮罩叠加（不刷整块红板）
    yx_fac: set[tuple[int, int]] = set()

    # 其余所有 # 格 → 朱红宫墙 + 深黛青琉璃墙帽内院墙（包含月门两侧 2 格厚墙段）
    handled = roof_block_cells | lane_cells | yx_fac
    main_hall_cells = {(c, r) for (c, r) in walls if 20 <= c <= 44 and 2 <= r <= 22}
    handled |= main_hall_cells
    courtyard_walls = walls - handled
    draw_courtyard_walls(img, courtyard_walls, walls, set())

    # 前庭东西回廊廊檐与红柱（画在墙格内缘）
    draw_gallery_edges(img, terrain, walls)
    draw_gallery_colonnade(img, walls)

    # 门槛石与月门白石门框（所有 = 门格）
    draw_gate_thresholds(img, gates, walls, terrain)

    # 4 尊石狮座底衬（干净石座方框地纹，画在本 o 格内，石狮与圆石座贴图由运行时 CiningLionVisual 绘制）
    # 批次 C6：底衬与接触影按 ×4/3 放大（原 38×35 源 px → 50×46），与运行时石狮圆石座的显示尺寸对齐
    lion_cells = {(c, r) for c, r in points.get("lions", [])}
    llay = Image.new("RGBA", img.size, (0, 0, 0, 0))
    dl = ImageDraw.Draw(llay, "RGBA")
    for (c, r) in sorted(lion_cells):
        cx, cy = (c + 0.5) * S, (r + 0.5) * S
        dl.rounded_rectangle((cx - 25, cy - 21, cx + 25, cy + 25), radius=5, fill=rgba((198, 194, 178), 210),
                             outline=rgba((146, 144, 130), 220), width=2)
        dl.rounded_rectangle((cx - 20, cy - 16, cx + 20, cy + 20), radius=4, outline=rgba((228, 224, 208), 190), width=1)
    img.alpha_composite(llay)
    for (c, r) in sorted(lion_cells):
        A.draw_contact_shadow(img, (c + 0.5) * S, (r + 0.5) * S + 4, 27, 12, alpha=70)

    # [HOOK-GROUND] 全局建筑投影：屋面 / 宫墙 / 正殿 → 地面与水面。
    # 唯一投影真值：墙与屋面绘制函数里不得再烘任何落在非墙格上的地面柔影（否则与本步叠加变黑）。
    if GROUND is not None:
        hook_ctx.update({
            "roof_block_cells": roof_block_cells, "lane_cells": lane_cells,
            "main_hall_cells": main_hall_cells, "courtyard_walls": courtyard_walls,
            "lion_cells": lion_cells,
        })
        GROUND.paint_shadows(img, hook_ctx)

    # 立物接触影（画在底图根底位置；立物本体不进底图块）
    for p in props:
        c, r = p["at"]
        disp = standee_display_sprite(p["name"], p["w"], p["h"], p.get("flip", False))
        sw, sh = disp.size
        x_src = prop_anchor_x_src(p)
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
                        ImageDraw.Draw(pet_l, "RGBA").ellipse((px - 2.4, py - 1.4, px + 2.4, py + 1.4),
                                                      fill=rgba(rng.choice([P["blossom"], P["blossom_light"], P["blossom_white"]]), 190))
                        img.alpha_composite(pet_l)

    # 日光洗色（轻微暖金氛围，保持朱墙金瓦饱和度）
    img = A.draw_light_wash(img, alpha=11)

    # 7) 立物探针与运行时登记（方案 A 解耦）：
    #   - 碰撞 ASCII `o` = 水 w + 花圃 g + 4 狮座 + 接地底座探针（非水非狮非 g 的 o 与底座探针严格一一对应）；
    #   - 非树立物运行时 `probes` = 接地底座探针（全部在 `o` 上、非空）；
    #   - 5 棵树 `probes` = 树冠 alpha 覆盖探针（供雾态显隐与 ciningTreeOccludesActor，运行时碰撞不读 probes）。
    standees: list[dict] = []
    standee_warning: list[str] = []
    covered_by_standee: set[tuple[int, int]] = set()       # 运行时 meta.probes 覆盖格（非树=底座，树=树冠视觉探针）
    base_probe_union: set[tuple[int, int]] = set()         # 碰撞底座探针并集
    base_probe_audit: list[dict] = []
    probe_ctx = build_base_probe_context(data)
    for prop in props:
        name = prop["name"]
        c, r = prop["at"]
        base_probes, _ = compute_base_probes(prop, data, probe_ctx)
        if not base_probes:
            standee_warning.append(f"standee {name}@{c},{r} has NO grounding base probes")
        for bp in base_probes:
            pc, rr = bp["col"], bp["row"]
            ch = rows[rr][pc]
            if ch != "o":
                standee_warning.append(f"base probe {name}@{c},{r} cell {pc},{rr} is not ASCII o (is {ch})")
            if bp["boxSolid"] < 0.15 and not bp["isCenter"]:
                standee_warning.append(f"base probe {name}@{c},{r} cell {pc},{rr} boxSolid {bp['boxSolid']:.3f} < 0.15 non-center")
            base_probe_union.add((pc, rr))
            covered_by_standee.add((pc, rr))
        if name in ("tree-bloom", "tree-bare"):
            probes = compute_standee_probes(name, c, r, prop["w"], prop["h"], bool(prop.get("flip")),
                                            float(prop.get("offsetX", 0)) / 2.0)
        else:
            probes = [{"col": bp["col"], "row": bp["row"], "weight": bp["weight"]} for bp in base_probes]
        if not probes:
            standee_warning.append(f"standee {name}@{c},{r} has empty runtime probes")
        x_src = prop_anchor_x_src(prop)
        y_src = (r + 1) * S
        standees.append({
            "name": name, "key": STANDEE_KEY[name],
            "x": int(round(x_src * 2)), "y": int(round(y_src * 2)),
            "w": prop["w"], "h": prop["h"],
            "col": c, "row": r,
            "flip": bool(prop.get("flip")),
            "probes": probes,
            "baseProbes": [{"col": bp["col"], "row": bp["row"], "weight": bp["weight"]} for bp in base_probes],
        })
        base_probe_audit.append({
            "index": len(standees) - 1, "name": name, "at": [c, r],
            "baseProbes": base_probes,
            "runtimeProbesAreBaseOnly": name not in ("tree-bloom", "tree-bare"),
        })
    if standee_warning:
        print("[kunning] STANDEE PROBE PROBLEMS:")
        for w in standee_warning:
            print("   -", w)
        raise SystemExit(1)

    # 每个非水、非 g 花圃、非狮座的 ASCII o 必须来自接地底座探针；每个底座探针格必须是 ASCII o
    uncovered = []
    for r in range(ROWS):
        for c in range(COLS):
            if rows[r][c] == "o" and (c, r) not in water and (c, r) not in grass_cells and (c, r) not in lion_cells:
                if (c, r) not in base_probe_union:
                    uncovered.append((c, r))
    missing_base_o = sorted(cell for cell in base_probe_union if rows[cell[1]][cell[0]] != "o")
    g_not_o = sorted((c, r) for (c, r) in grass_cells if rows[r][c] != "o")
    if uncovered or missing_base_o or g_not_o:
        print(f"[kunning] o-derivation mismatch: uncovered(non-base o)={uncovered} missingBaseO={missing_base_o} gNotO={g_not_o}")
        raise SystemExit(1)
    # s 御路与 m 回廊主通道绝不留 o 空气墙
    so_airwalls = [(c, r) for r in range(ROWS) for c in range(COLS)
                   if rows[r][c] == "o" and terrain[r][c] in ("s", "m") and (c, r) not in water]
    if so_airwalls:
        print(f"[kunning] forbidden o on s/m surfaces: {so_airwalls}")
        raise SystemExit(1)

    # 8) 切块导出 20 块（16×18 格 = 768×864 源 px；不烘立物本体）
    blocks = []
    for br in range(BLOCK_ROWS):
        for bc in range(BLOCK_COLS):
            idx = br * BLOCK_COLS + bc
            box = (bc * BLOCK_W * S, br * BLOCK_H * S, (bc + 1) * BLOCK_W * S, (br + 1) * BLOCK_H * S)
            rgba_block = img.crop(box)
            alpha_min, alpha_max = rgba_block.getchannel("A").getextrema()
            assert (alpha_min, alpha_max) == (255, 255), f"terrain block {idx} has non-opaque alpha pixels ({alpha_min}..{alpha_max}) — forbidden transparent holes!"
            block = rgba_block.convert("RGB")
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
    full_rgb = img.convert("RGB")
    preview_src = full_rgb.convert("RGBA")
    for prop in sorted(props, key=lambda p: ((p["at"][1] + 1) * 96, p["at"][0])):
        disp = standee_display_sprite(prop["name"], prop["w"], prop["h"], prop.get("flip", False))
        sw, sh = disp.size
        c, r = prop["at"]
        x_src = prop_anchor_x_src(prop)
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
        p = OUT_DIR / Path(b["url"]).name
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
        "baseProbeAudit": base_probe_audit,
        "baseProbeCells": sorted([[c, r] for (c, r) in base_probe_union]),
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
            "missingBaseOCells": len(missing_base_o),
            "gNotOCells": len(g_not_o),
            "soAirwallOCells": len(so_airwalls),
            "baseProbeUnionCells": len(base_probe_union),
            "source": "src/map/rooms/ch01-kunning.ts",
        },
        "preview": {"full": "kunning-full.png", "optFull": ".evidence/kunning-opt/map-full-after.png",
                    "zoom": ["hall", "south", "forecourt", "west", "east", "pool"]},
    }
    (EVIDENCE / "map-manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2))
    print(f"[kunning] ALL CHECKS PASSED: o-derivation exact bijection (base probes {len(base_probe_union)} cells, water {len(water)}, lions {len(lion_cells)}, grass g {len(grass_cells)}), no o on s/m, probes on o/# ok, props {len(standees)}")
    print(f"[kunning] 20 blocks -> {_rel(OUT_DIR)} ({BLOCK_W * S}x{BLOCK_H * S} src px; total {manifest['blocksTotalBytes'] / 1024:.0f} KB)")
    print(f"[kunning] standees {len(standees)} (runtime probes cells {len(covered_by_standee)}) byName={json.dumps(by_name, ensure_ascii=False)}")
    print(f"[kunning] overhead {len(overhead_runs)} runs; water rects {water_rects}; grass cells {len(grass_cells)}; f cells {sum(t.count('f') for t in terrain)}")
    print(f"[kunning] walkable(open canonical) {walkable}; walls {len(walls)}; gen -> {_rel(GEN_TS)}; preview -> {_rel(OPT_EVIDENCE / 'map-full-after.png')}")


if __name__ == "__main__":
    main()
