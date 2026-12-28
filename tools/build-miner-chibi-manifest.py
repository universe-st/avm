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
    ("miner.sweep", "miner_sweep.json", "public/assets/img/character/battle/miner_attack_sweep.webp", "矿工·清除单元", "钻臂横扫（AI 序列 v3 smy77s6cec9af1a，严格左侧身；重拍版）"),
    ("miner.thrust", "miner_thrust.json", "public/assets/img/character/battle/miner_attack_thrust.webp", "矿工·清除单元", "钻头突进（AI 序列 smy77nakw2b689d）"),
    ("miner.quake", "miner_quake.json", "public/assets/img/character/battle/miner_attack_quake.webp", "矿工·清除单元", "核心脉冲砸地（AI 序列 smy77nal372a6ac）"),
    ("miner.patrol.scout", "patrol_scout.json", "public/assets/img/character/battle/miner_patrol_attack_scout.webp", "矿工·巡逻单元", "侦查攻击（AI 序列 smy77nalb4e71d0）"),
    ("miner.patrol.info", "patrol_info.json", "public/assets/img/character/battle/miner_patrol_attack_info.webp", "矿工·巡逻单元", "信息优势（AI 序列 smy77nali196ff4）"),
    ("miner.guard.fist", "guard_fist.json", "public/assets/img/character/battle/miner_guard_attack_fist.webp", "矿工·守卫单元", "铁拳进攻（AI 序列 v3 smy77s6c422f6e4，严格左侧身单臂直拳）"),
]


def stats_for(path: Path) -> dict:
    j = json.loads(path.read_text())
    first = j["measured"]["firstFrameHeight"]
    scale = round(371 / first, 4)
    return {
        "file": j["file"], "frameWidth": j["frameWidth"], "frameHeight": j["frameHeight"],
        "frames": j["frames"], "hitFrame": j["hitFrame"], "originX": j["originX"],
        "sheet": j["sheet"], "firstFrameHeight": first, "scale": scale,
        "effectiveFirstFrameHeight": round(first * scale, 1),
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
        "reason": "2026-12-28 用户：普通矿工缩小后头身比例不符合一贯画风，重新生成素材（Q版三头身，与周全/御厨一致的圆润卡通比例）；随后追加「全面美化三个矿工的攻击动作和特效，可生成素材。」→ 6 条技能帧条改用 MiniMax-H3 AI 动作序列并叠加 runtime 特效；再追加「幻影变成矿工时候也要有特效和音效」→ 蚀变专属 SFX + 蓄力/显形两段特效。",
        "display": {"displayScale": 0.458, "figureHeight": 371, "frameHeight": 400, "bottom": 394, "note": "与周全同档屏显高约170设计px；帧宽因 Q 版大头而分别为 320/272/448。"},
        "generationStack": {
            "image": {"module": "game-material-master/image", "model": "doubao-seedream-5-5-261028", "size": "2048x2048", "count": 2, "refs": ["zhou_q_proportion_style.png（Q版三头身比例参考）", "对应单元旧写实立绘（材质/配色/装备身份参考）"], "keyColor": "#00FF00"},
            "spriteTurn": {"module": "game-material-master/sprite", "mode": "turn", "backend": "minimax", "frames": 32, "safePlate": "source-plate --fit-long 1700 缩进 2048 纯绿画布；守卫先裁掉黑边"},
            "static": {"script": ".dsh/skills/avm-8dir-sprite/scripts/make-static-sprite.py", "out": "public/assets/img/character/battle/{miner,miner-patrol,miner-guard}/*.png", "whiteFix": "guard 白底：边界连通浅灰白 + 面积≥400 的封闭浅色背景洞 → #00FF00 后再抽"},
            "heads": {"script": "tools/make-battle-heads.py", "only": "miner,miner_patrol,miner_guard", "note": "巡逻改回默认 40%/22% 裁切（Q版大头）；产物 128×128"},
            "attackStrips": {
                "generator": "game-material-master sequence（MiniMax-H3 优云智算，4s 1080P，promptOptimizer=false，12 帧）+ tools/make-miner-patrol-guard.py sheet（整段单缩放、首帧高基准、全片同一倍率、满量 despill）",
                "jobs": {"miner.sweep": "smy77s6cec9af1a", "miner.thrust": "smy77nakw2b689d", "miner.quake": "smy77nal372a6ac", "miner.patrol.scout": "smy77nalb4e71d0", "miner.patrol.info": "smy77nali196ff4", "miner.guard.fist": "smy77s6c422f6e4"},
                "note": "6 条全部改回 AI 动作序列（青色/金橙弧光、砸地火焰、黄绿扫描、雷达环、铁拳直击均为序列自带动作光效）；首帧站立被动作/特效并集压小的条目由 keys.ts scale 倍率在 playStrike 中拉回 371 基准（收势恢复 baseScale）。12×340=4080<4096；touchEdges=[]。",
            },
            "runtimeFx": {"file": "src/ui/miner-strike-fx.ts", "note": "命中帧叠加方向冲击弧/地环裂纹/火星金属碎片/信标连线/轻震；信息优势施法加雷达环+连线；不用全屏闪白；全部透传 reduced（只留静态图形）。"},
            "infiltrationFx": {
                "sfxJob": "fmy78iyjcb6d244",
                "sfxTake": "kmy78jelv842f30",
                "sfxRaw": "1.79s / 44.1kHz / stereo mp3（.evidence/miner-attack-fx/sfx-raw 留底）",
                "sfxPolish": "ffmpeg atrim 0.105–1.70s + volume 3.2dB + 首尾淡入淡出 + alimiter；输出 24kHz mono 112k mp3：1.595s / 23,565 B / mean −19.0dB / max −4.2dB",
                "sfxAsset": "public/assets/audio/sfx/battle_infiltration.mp3（audio.sfx.battle_infiltration，battle.common）",
                "runtime": "src/ui/miner-infil-fx.ts（playInfiltrationChargeFx / playInfiltrationRevealFx）+ battle-ch01-scene.ts animateInfiltration：蓄力 360ms → 换装显形 280ms 补间，专属音效 rate 1.15、首只音量 0.64/后续 0.5",
                "note": "幻影→矿工蚀变时：换装前暗红地环/故障条/火星，换装瞬间白金光柱+白/金/红三环+碎屑，新矿工从 1.16× 站姿倍率弹性落位；不用全屏闪白；reduced 下仍播专属音效、只留静态图形。",
            },
        },
        "units": units,
        "animations": anims,
        "evidence": {
            "work": ".evidence/character/battle/q_work/",
            "plates": ["assets-src/character/battle/miner_clear_q_turn_source_green.webp", "assets-src/character/battle/miner_patrol_q_turn_source_green.webp", "assets-src/character/battle/miner_guard_q_turn_source_green.webp"],
            "boards": [".evidence/character/battle/q_work/static8-board.png", ".evidence/character/battle/q_work/heads.png", ".evidence/character/battle/q_work/attack-contact.png", ".evidence/character/battle/q_work/guard-turn-originals/"],
            "aiBoards": [".evidence/character/battle/q_attack2/ai-large-v1.png", ".evidence/character/battle/q_attack2/ai-strips-v1.png", ".evidence/character/battle/q_attack2/ai-v3-board.png"],
            "infiltrationBoard": ".evidence/miner-attack-fx/board-infiltration.jpg",
        },
    }
    out = ROOT / "assets-src/character/battle/miner-chibi-manifest.json"
    out.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")
    print("[chibi-manifest]", out.relative_to(ROOT), out.stat().st_size, "B")


if __name__ == "__main__":
    main()
