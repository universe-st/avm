#!/usr/bin/env python3
"""生成 assets-src/character/battle/miner-chibi-manifest.json：Q 版三矿工当前素材清单。

从实际落盘的 8 向静态 PNG、头像 PNG、6 条技能 WebP 与 `.evidence/character/battle/stats/*.json`
读取尺寸/bbox/stats，记录 2026-12-28 重生成的 job/project/picks 与后处理口径。
"""
from __future__ import annotations

import json
from datetime import datetime
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
STATS = ROOT / ".evidence/character/battle/stats"

UNITS = [
    {
        "key": "clear",
        "label": "矿工·清除单元",
        "dir": "public/assets/img/character/battle/miner",
        "prefix": "miner",
        "frameWidth": 320,
        "frameHeight": 400,
        "dirs": ["down", "up", "left", "right", "down_left", "down_right", "up_left", "up_right"],
        "head": "public/assets/img/character/battle/heads/miner.png",
        "imageJob": {"id": "imy745c079c89f5", "picked": "out/img-00.png", "count": 2},
        "spriteProject": "pmy74ao95832034",
        "turnPicks": {"front": 0, "back": 26, "downRight": 12, "right": 16, "upRight": 18},
        "mirrored": {"downLeft": "downRight", "left": "right", "upLeft": "upRight"},
    },
    {
        "key": "patrol",
        "label": "矿工·巡逻单元",
        "dir": "public/assets/img/character/battle/miner-patrol",
        "prefix": "miner_patrol",
        "frameWidth": 272,
        "frameHeight": 400,
        "dirs": ["down", "up", "left", "right", "down_left", "down_right", "up_left", "up_right"],
        "head": "public/assets/img/character/battle/heads/miner_patrol.png",
        "imageJob": {"id": "imy745c0g684f7d", "picked": "out/img-00.png", "count": 2},
        "spriteProject": "pmy74ao9k8a7ae5",
        "turnPicks": {
            "front": 0, "downRight": 13, "right": 16, "upRight": 18, "back": 23,
            "upLeft": 26, "left": 28, "downLeft": 30,
        },
        "mirrored": {},
    },
    {
        "key": "guard",
        "label": "矿工·守卫单元",
        "dir": "public/assets/img/character/battle/miner-guard",
        "prefix": "miner_guard",
        "frameWidth": 448,
        "frameHeight": 400,
        "dirs": ["down", "up", "left", "right", "down_left", "down_right", "up_left", "up_right"],
        "head": "public/assets/img/character/battle/heads/miner_guard.png",
        "imageJob": {"id": "imy745c0o8f5f4c", "picked": "out/img-00.png", "count": 2},
        "spriteProject": "pmy74ao9t694adc",
        "turnPicks": {
            "front": 0, "downLeft": 8, "left": 10, "upLeft": 14, "back": 17,
            "upRight": 20, "right": 23, "downRight": 28,
        },
        "mirrored": {},
        "whiteKeyNote": "turn 视频把绿幕掉成浅灰白底（corner≈237,243,243）；静态抽取前先把边界连通 & 面积≥400px 的浅中性色区域（含被四肢围住的背景洞）替换回纯 #00FF00（guard-turn-originals 留底）。",
    },
]

ANIMATIONS = [
    ("miner.sweep", "miner_sweep.json", "public/assets/img/character/battle/miner_attack_sweep.webp", "矿工·清除单元", "钻臂横扫（程序化）"),
    ("miner.thrust", "miner_thrust.json", "public/assets/img/character/battle/miner_attack_thrust.webp", "矿工·清除单元", "钻头突进（程序化）"),
    ("miner.quake", "miner_quake.json", "public/assets/img/character/battle/miner_attack_quake.webp", "矿工·清除单元", "砸地冲击（程序化）"),
    ("miner.patrol.scout", "patrol_scout.json", "public/assets/img/character/battle/miner_patrol_attack_scout.webp", "矿工·巡逻单元", "侦查攻击（程序化）"),
    ("miner.patrol.info", "patrol_info.json", "public/assets/img/character/battle/miner_patrol_attack_info.webp", "矿工·巡逻单元", "信息优势（程序化）"),
    ("miner.guard.fist", "guard_fist.json", "public/assets/img/character/battle/miner_guard_attack_fist.webp", "矿工·守卫单元", "铁拳进攻（程序化）"),
]


def stats_for(path: Path) -> dict:
    j = json.loads(path.read_text())
    return {
        "file": j["file"], "frameWidth": j["frameWidth"], "frameHeight": j["frameHeight"],
        "frames": j["frames"], "hitFrame": j["hitFrame"], "originX": j["originX"],
        "sheet": j["sheet"], "firstFrameHeight": j["measured"]["firstFrameHeight"],
        "bottomMin": j["measured"]["bottomMin"], "bottomMax": j["measured"]["bottomMax"],
        "touchEdges": j["measured"]["touchEdges"], "jobId": j["jobId"],
    }


def main() -> None:
    units = {}
    for u in UNITS:
        files = []
        heights, bottoms, widths = [], [], []
        for d in u["dirs"]:
            f = ROOT / u["dir"] / f"{u['prefix']}_{d}.png"
            im = Image.open(f).convert("RGBA")
            a = np.asarray(im)[..., 3]
            ys, xs = np.where(a > 40)
            bbox = [int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1]
            files.append({"dir": d, "file": str(f.relative_to(ROOT)), "size": list(im.size), "bbox": bbox,
                          "figureH": bbox[3] - bbox[1], "bottom": bbox[3], "cx": round((bbox[0] + bbox[2]) / 2, 1)})
            heights.append(bbox[3] - bbox[1]); bottoms.append(bbox[3]); widths.append(bbox[2] - bbox[0])
        head = Image.open(ROOT / u["head"])
        units[u["key"]] = {
            **{k: v for k, v in u.items() if k not in ("dirs",)},
            "files": files,
            "measured": {"figureHMin": min(heights), "figureHMax": max(heights), "bottomMin": min(bottoms),
                         "bottomMax": max(bottoms), "widthMin": min(widths), "widthMax": max(widths)},
            "head": {"file": u["head"], "size": list(head.size)},
        }
    anims = []
    for skill, stat, wf, label, note in ANIMATIONS:
        s = stats_for(STATS / stat)
        s.update({"skill": skill, "label": label, "note": note, "file": wf})
        anims.append(s)
    manifest = {
        "schema": "avm-miner-chibi-manifest@1",
        "generatedAt": datetime.now().astimezone().isoformat(timespec="seconds"),
        "reason": "2026-12-28 用户：普通矿工缩小后头身比例不符合一贯画风，重新生成素材（Q版三头身，与周全/御厨一致的圆润卡通比例）。",
        "display": {"displayScale": 0.458, "figureHeight": 371, "frameHeight": 400, "bottom": 394, "note": "与周全同档屏显高约170设计px；帧宽因 Q 版大头而分别为 320/272/448。"},
        "generationStack": {
            "image": {"module": "game-material-master/image", "model": "doubao-seedream-5-5-261028", "size": "2048x2048", "count": 2, "refs": ["zhou_q_proportion_style.png（Q版三头身比例参考）", "对应单元旧写实立绘（材质/配色/装备身份参考）"], "keyColor": "#00FF00"},
            "spriteTurn": {"module": "game-material-master/sprite", "mode": "turn", "backend": "minimax", "frames": 32, "safePlate": "source-plate --fit-long 1700 缩进 2048 纯绿画布；守卫先裁掉黑边"},
            "static": {"script": ".dsh/skills/avm-8dir-sprite/scripts/make-static-sprite.py", "out": "public/assets/img/character/battle/{miner,miner-patrol,miner-guard}/*.png", "whiteFix": "guard 白底：边界连通浅灰白 + 面积≥400 的封闭浅色背景洞 → #00FF00 后再抽"},
            "heads": {"script": "tools/make-battle-heads.py", "only": "miner,miner_patrol,miner_guard", "note": "巡逻改回默认 40%/22% 裁切（Q版大头）；产物 128×128"},
            "attackStrips": {"generator": "tools/make-q-miner-attacks.py（清除 3 条 + 巡逻侦查）与 tools/make-miner-patrol-guard.py fallback-fist/fallback-info（守卫铁拳、巡逻信息优势）", "note": "全部从新 Q 版静态左向图程序化生成 12 帧；无 AI 重绘，头身比例全程一致；首帧高 371（quake 351 因空中/落地并集），底边≤394，touchEdges=[]。"},
        },
        "units": units,
        "animations": anims,
        "evidence": {
            "work": ".evidence/character/battle/q_work/",
            "plates": ["assets-src/character/battle/miner_clear_q_turn_source_green.webp", "assets-src/character/battle/miner_patrol_q_turn_source_green.webp", "assets-src/character/battle/miner_guard_q_turn_source_green.webp"],
            "boards": [".evidence/character/battle/q_work/static8-board.png", ".evidence/character/battle/q_work/heads.png", ".evidence/character/battle/q_work/attack-contact.png", ".evidence/character/battle/q_work/guard-turn-originals/"],
        },
    }
    out = ROOT / "assets-src/character/battle/miner-chibi-manifest.json"
    out.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")
    print("[chibi-manifest]", out.relative_to(ROOT), out.stat().st_size, "B")


if __name__ == "__main__":
    main()
