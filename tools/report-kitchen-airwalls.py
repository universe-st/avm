#!/usr/bin/env python3
"""2026-12-06 邮件 uid=241「空气墙排查」离线报告。

拿**碰撞真值**（`src/map/rooms/ch01-kitchen.ts` 的 ASCII）和**画面真值**
（合成脚本 `tools/compose-kitchen-map.py` 产出的 `assets-src/map/ch01/kitchen-map/map-visual.txt`）
逐格对拍，输出：

  A. 空气墙：ASCII 挡路（`#`/`o`），画面却是地面（`.`）—— 玩家会撞上看不见的东西
  B. 穿模（墙）：ASCII 可走，画面却是墙砖（`#`）—— 人能走进墙里
  C. 画着道具但脚下能走（`P` 盖在可走格上）—— 踩在案台/灶台上走，观感问题，不挡人

画面真值不是猜颜色得来的：合成脚本本来就知道哪一格铺了墙砖、哪一格摆了哪个道具，
所以 `map-visual.txt` 是**生成图的那份代码自己写的账**（'#' 墙砖 / 'P' 道具 / '.' 地面）。

用法：
  python3 tools/report-kitchen-airwalls.py            # 人类可读
  python3 tools/report-kitchen-airwalls.py --json     # 机器可读
先跑一次 `python3 tools/compose-kitchen-map.py` 保证快照是最新的（`pnpm check` 的
`test/kitchen-airwall.test.ts` 也会在快照过期时变红）。
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ROOM = ROOT / "src/map/rooms/ch01-kitchen.ts"
VISUAL = ROOT / "assets-src/map/ch01/kitchen-map/map-visual.txt"

BLOCKING = set("#o")
WALKABLE = set(".~P=")


def load() -> tuple[list[str], list[str]]:
    rows = re.findall(r"'([.#~Po=]{32})'", ROOM.read_text(encoding="utf-8"))
    visual = VISUAL.read_text(encoding="utf-8").split()
    if len(rows) != 64 or {len(r) for r in rows} != {32}:
        raise SystemExit(f"ASCII 尺寸不对：{len(rows)} 行")
    if len(visual) != 64 or {len(v) for v in visual} != {32}:
        raise SystemExit(f"视觉格快照尺寸不对：{len(visual)} 行（先跑 tools/compose-kitchen-map.py）")
    return rows, visual


def main() -> int:
    rows, visual = load()
    airwalls, see_through, walk_over = [], [], []
    for r in range(64):
        for c in range(32):
            ch, vis = rows[r][c], visual[r][c]
            if ch in BLOCKING and vis == ".":
                airwalls.append({"col": c, "row": r, "ascii": ch})
            elif ch in WALKABLE and vis == "#":
                see_through.append({"col": c, "row": r, "ascii": ch})
            elif ch in WALKABLE and vis == "P":
                walk_over.append({"col": c, "row": r, "ascii": ch})

    if "--json" in sys.argv:
        print(json.dumps({"airWalls": airwalls, "seeThrough": see_through,
                          "walkOverProps": walk_over}, ensure_ascii=False, indent=2))
        return 0

    print("=== 逐格对照（V=画面 / A=ASCII）===")
    print("    V: # 墙砖   P 道具   . 地面")
    for r in range(64):
        print(f"{r:2d} V {visual[r]}")
        print(f"   A {rows[r]}")

    print()
    print(f"=== A. 空气墙：碰撞挡路，画面是地面（{len(airwalls)} 格）===")
    for h in airwalls:
        print(f"  (col {h['col']:2d}, row {h['row']:2d}) ascii={h['ascii']}")
    print()
    print(f"=== B. 穿模：碰撞可走，画面是墙砖（{len(see_through)} 格）===")
    for h in see_through:
        print(f"  (col {h['col']:2d}, row {h['row']:2d}) ascii={h['ascii']}")
    print()
    print(f"=== C. 画着道具却可走（{len(walk_over)} 格，观感问题、不挡人）===")
    for h in walk_over:
        print(f"  (col {h['col']:2d}, row {h['row']:2d}) ascii={h['ascii']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
