#!/usr/bin/env python3
"""坤宁宫补充配色表（仅共享调色；**不再**用 Pillow 画任何立物）。

2026-12-29 用户反馈：邮件里被否的 10 张程序绘立物（rockery/flowerbed/stall/stele/hedge/
lantern/edict-pile/draft-box/tree-bloom/tree-bare）全部废弃：
  - 立物改由游戏素材大师（Seedream 5.5 原生透明 / 后期重绘）生成后裁切进
    `public/assets/img/map/ch01/kunning/standees/*.webp`，compose 只读校验并烘进底图/探针；
  - `stall` 摊棚、`flowerbed` 花坛已移除；2026-12-30 二次审图再撤 `stele` 石碑，
    5 处 `draft-box` 放大宝箱改为 `edict-pile` 纸堆（144×94，禁止再复用宝箱贴图当立物）。
详见 `docs/ASSET-CREDITS.md` 坤宁宫节与 `.evidence/kunning-props/`。
"""
from __future__ import annotations

# 坤宁宫补充配色（朱红宫墙 / 明黄卷轴 / 朱漆 / 暖金灯）
K = {
    "lacquer": (152, 34, 30),
    "lacquer_light": (206, 64, 48),
    "lacquer_dark": (92, 20, 22),
    "ivory": (240, 228, 200),
    "paper": (244, 226, 170),
    "paper_light": (253, 242, 204),
    "paper_dark": (196, 164, 96),
    "gold_trim": (226, 178, 86),
    "gold_hi": (252, 226, 148),
    "wood": (96, 64, 44),
    "wood_dark": (58, 36, 26),
    "wood_light": (140, 98, 66),
    "moss_hi": (124, 150, 92),
    "hydrangea_blue": (146, 164, 208),
    "hydrangea_pale": (196, 206, 234),
    "blossom_deep": (196, 104, 132),
    "brass": (186, 142, 62),
    "brass_dark": (104, 72, 30),
}
