#!/usr/bin/env python3
"""汇总 矿工·巡逻单元 / 矿工·守卫单元 素材清单。

读 assets-src/character/battle/miner-patrol-guard-manifest.json 的固定元信息 +
.evidence/character/battle/stats/*.json（由 tools/make-miner-patrol-guard.py sheet /
fallback-fist 生成）+ 实测静态 PNG / 头像，写出最终清单。可重复运行（幂等，仅 generatedAt 变）。

用法：python3 tools/build-miner-patrol-guard-manifest.py [--manifest <path>]
"""

from __future__ import annotations

import argparse
import hashlib
import json
from datetime import datetime
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "assets-src/character/battle/miner-patrol-guard-manifest.json"
STATS = ROOT / ".evidence/character/battle/stats"
DIRS = ["down", "down_left", "left", "up_left", "up", "up_right", "right", "down_right"]
FRAME_H = 400


def rel(path: Path) -> str:
    return str(path.resolve().relative_to(ROOT))


def digest(path: Path) -> dict:
    data = path.read_bytes()
    return {"bytes": len(data), "sha256": hashlib.sha256(data).hexdigest()}


def measure_static(path: Path, center: float) -> dict:
    im = Image.open(path).convert("RGBA")
    arr = np.asarray(im)
    alpha = arr[..., 3]
    ys, xs = np.where(alpha > 40)
    semi = (alpha >= 1) & (alpha <= 128)
    rgb = arr[..., :3][semi].astype(int)
    green = rgb[:, 1] - np.maximum(rgb[:, 0], rgb[:, 2]) if len(rgb) else np.zeros(1)
    border = max(int(alpha[0].max()), int(alpha[-1].max()), int(alpha[:, 0].max()), int(alpha[:, -1].max()))
    return {
        "file": "public/assets/img/character/battle/" + rel(path).split("character/battle/")[1],
        "size": [im.width, im.height],
        "bbox": [int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1],
        "w": int(xs.max() - xs.min() + 1),
        "h": int(ys.max() - ys.min() + 1),
        "top": int(ys.min()),
        "bottom": int(ys.max()) + 1,
        "cx": round(float((xs.min() + xs.max() + 1) / 2), 1),
        "centerTarget": center,
        "borderAlphaMax": border,
        "semiGreenP95": round(float(np.percentile(green, 95)), 1),
        **digest(path),
    }


def measure_head(path: Path) -> dict:
    im = Image.open(path).convert("RGBA")
    arr = np.asarray(im)
    alpha = arr[..., 3]
    ys, xs = np.where(alpha > 0)
    return {
        "file": rel(path),
        "size": [im.width, im.height],
        "mode": im.mode,
        "alphaBbox": [int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1],
        "cornerAlpha": [int(alpha[0, 0]), int(alpha[0, -1]), int(alpha[-1, 0]), int(alpha[-1, -1])],
        "centerAlpha": int(alpha[im.height // 2, im.width // 2]),
        **digest(path),
    }


def unit_block(unit: str, meta: dict) -> dict:
    folder = ROOT / meta["directory"]
    prefix = meta["prefix"]
    files = []
    for direction in DIRS:
        files.append(measure_static(folder / f"{prefix}_{direction}.png", meta["centerX"]))
    head = measure_head(ROOT / meta["head"])
    return {
        "id": unit,
        "label": meta["label"],
        "role": meta["role"],
        "distinctSilhouette": meta["distinctSilhouette"],
        "directory": meta["directory"],
        "files": files,
        "head": head,
        "frameWidth": meta["frameWidth"],
        "frameHeight": FRAME_H,
        "figureHeight": 371,
        "bottom": 394,
        "centerX": meta["centerX"],
        "frameWidthReason": meta["frameWidthReason"],
        "referenceBaseline": meta["referenceBaseline"],
        "imageJobId": meta["imageJobId"],
        "chosenImage": meta["chosenImage"],
        "chosenImagePath": meta["chosenImagePath"],
        "identityPromptSummary": meta["identityPromptSummary"],
        "identityGenerationMethod": "游戏素材大师 image 模块（doubao-seedream-5-5-261028，2048×2048，refs=miner_down.png+portrait_miner.png）→ 选图并归一纯绿 #00FF00 身份源图",
        "turnSourcePlate": meta["turnSourcePlate"],
        "turnProjectId": meta["turnProjectId"],
        "turnProjectName": meta["turnProjectName"],
        "turnVideo": meta["turnVideo"],
        "turnPromptSummary": meta["turnPromptSummary"],
        "turnPicks": meta["turnPicks"],
        "turnPickReason": meta["turnPickReason"],
        "staticGenerationMethod": "MiniMax 转圈视频（32 帧）→ cutTurnFrames 选 8 向 → tools/make-static-sprite.py 归一（首帧高 371 / 底 394 / 中心 frameWidth/2，逐向独立缩放到同高，透明底）→ tools/make-miner-patrol-guard.py despill-static 满量去绿残（只动绿通道不改 alpha/bbox；半透明绿度 p95 43–63 → 0.0，borderAlphaMax=0）",
        "headGenerationMethod": "tools/make-battle-heads.py --only（128×128，内容 116px，圆形裁切，透明底）",
    }


def animation_block(stats_path: Path, extra: dict) -> dict:
    data = json.loads(stats_path.read_text())
    data.update(extra)
    data["statsFile"] = rel(stats_path)
    data["sha256"] = hashlib.sha256((ROOT / data["file"]).read_bytes()).hexdigest()
    data["bytes"] = (ROOT / data["file"]).stat().st_size
    return data


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--manifest", type=Path, default=OUT)
    args = parser.parse_args()

    units = {
        "patrol": unit_block(
            "miner-patrol",
            {
                "label": "矿工·巡逻单元",
                "role": "轻捷侦察型机器人",
                "distinctSilhouette": "瘦长窄肩、细腰长腿、椭圆头盔中央一枚大号圆形猩红独眼、头顶右侧细长天线+左侧小圆雷达盘、细长三指机械手、无钻头；与清除单元(圆盔横眼缝+螺旋钻头)轮廓一眼可辨。",
                "directory": "public/assets/img/character/battle/miner-patrol",
                "prefix": "miner_patrol",
                "frameWidth": 272,
                "centerX": 136,
                "frameWidthReason": "沿用现有战斗矿工基准 272×400：最宽方向 160px（up）远小于 272，8 向可统一 272 宽。",
                "referenceBaseline": "现有 miner_* 8 向 272×400、高 371、底边 394、中心 136；BATTLE_MINER_ART.figureHeight=371。",
                "head": "public/assets/img/character/battle/heads/miner_patrol.png",
                "imageJobId": "imy71935i58b4ba",
                "chosenImage": "out/img-01.png",
                "chosenImagePath": "~/.dsh/game-material-master/image-jobs/imy71935i58b4ba/out/img-01.png",
                "identityPromptSummary": "纯绿幕全身正面身份设定图：同系列锈蚀深青灰铁皮/铆钉/蓝色关节环/猩红眼；巡逻单元=更瘦更高、窄肩细腰长腿、单枚大圆独眼、天线+雷达盘、三指机械手、无钻头；单人全身居中、纯 #00FF00 背景、无地面/阴影/文字。",
                "turnSourcePlate": "assets-src/character/battle/miner_patrol_turn_source_green.png",
                "turnProjectId": "pmy71bw79a24394",
                "turnProjectName": "矿工·巡逻单元 战斗八向",
                "turnVideo": {
                    "backend": "minimax",
                    "taskId": "video-01a2bbd6-9f6d-76c1-a00d-bd4b34f80a4d",
                    "frames": 32,
                    "status": "succeeded",
                    "sourcePlateNote": "2048×2048 纯绿归一（原始前景 bbox 644,98–1391,1962，高 1865=91%）；未缩边（与现有 miner 源图 89.5% 高一致）。",
                },
                "turnPromptSummary": "固定机位/固定构图；首帧即参考图巡逻单元站姿；仅绕竖轴匀速转满 360°、首尾无缝，不摆臂不点头；纯绿 #00FF00 无阴影无道具；全身居中不裁切；红独眼/天线红灯/蓝关节环持续发光。",
                "turnPicks": {"front": 0, "downLeft": 4, "left": 6, "upLeft": 9, "back": 13, "upRight": 16, "right": 19, "downRight": 24},
                "turnPickReason": "实测 32 帧头宽带/bbox 宽/红眼重心+目检：f00 正面；f04 左前 3/4；f06 左侧纯侧；f09 左后 3/4；f13 背面；f16 右后 3/4；f19 右侧纯侧；f24 右前 3/4。本视频旋转方向为正面→左→背→右→正面。",
            },
        ),
        "guard": unit_block(
            "miner-guard",
            {
                "label": "矿工·守卫单元",
                "role": "厚重防御型机器人",
                "distinctSilhouette": "宽肩叠层护肩甲、低嵌小圆盔+横向猩红眼缝、画面左侧前臂方形铆钉铁盾、画面右侧夸张巨大液压铁拳、粗短腿宽脚掌；与清除单元/巡逻单元轮廓一眼可辨。",
                "directory": "public/assets/img/character/battle/miner-guard",
                "prefix": "miner_guard",
                "frameWidth": 448,
                "centerX": 224,
                "frameWidthReason": "按实测最宽方向（down 归一化宽 428px @高 371）+ 左右余量取整 448（8 向统一 448×400；272 会把 down/up/四斜向压扁到 236–355 高并贴边，故不沿用 272）。",
                "referenceBaseline": "高度/底边/中心/角色高沿用现有 miner 基准 371/394/frameWidth/2；仅帧宽因宽肩体型扩到 448。",
                "head": "public/assets/img/character/battle/heads/miner_guard.png",
                "imageJobId": "imy71936111f11c",
                "chosenImage": "out/img-00.png",
                "chosenImagePath": "~/.dsh/game-material-master/image-jobs/imy71936111f11c/out/img-00.png",
                "identityPromptSummary": "纯绿幕全身正面身份设定图：同系列锈蚀深青灰铁皮/铆钉/蓝色关节环/红眼；守卫单元=更宽更壮更敦实、宽大叠层弧形护肩、双肩之间小圆盔+横向猩红眼缝、画面左侧前臂方形铆钉铁盾、画面右侧双倍大液压铁拳、盾形胸甲红指示灯；单人全身居中、纯 #00FF00、无地面/阴影/文字。",
                "turnSourcePlate": "assets-src/character/battle/miner_guard_turn_source_green.png",
                "turnProjectId": "pmy71bw7le37fab",
                "turnProjectName": "矿工·守卫单元 战斗八向",
                "turnVideo": {
                    "backend": "minimax",
                    "taskId": "video-01a2bbd6-a353-7e78-9aa7-028e0ba72833",
                    "frames": 32,
                    "status": "succeeded",
                    "sourcePlateNote": "2048×2048 纯绿归一后把前景等比缩到长边 1600 居中（bbox 224,330–1823,1717；w1600×h1388），给宽肩/盾牌旋转留边。",
                },
                "turnPromptSummary": "固定机位/固定构图；首帧即参考图守卫单元站姿（宽肩护甲、小圆盔红眼缝、左前臂方盾、右臂巨拳）；仅绕竖轴匀速转满 360°、不摆臂不挥拳不放下盾；纯绿 #00FF00 无阴影无道具；全身含盾/拳居中不裁切；红眼缝/蓝关节环持续发光。",
                "turnPicks": {"front": 0, "downLeft": 26, "left": 24, "upLeft": 21, "back": 17, "upRight": 14, "right": 11, "downRight": 9},
                "turnPickReason": "实测 32 帧头宽带/bbox 宽+目检：f00 正面；f09 右前 3/4（头宽 330≈0.72×正面）；f11 右侧纯侧；f14 右后 3/4；f17 背面；f21 左后 3/4；f24 左侧纯侧；f26 左前 3/4。本视频旋转方向为正面→右→背→左→正面（与巡逻相反）。",
            },
        ),
    }

    animations = [
        animation_block(
            STATS / "patrol_scout.json",
            {
                "promptSummary": "纯绿幕特效素材/严禁任何建筑地板影子；2D 横版侧视精灵朝左；瘦长巡逻单元与首帧一致；独眼略亮+右臂腰侧蓄力→向正左短促直线突刺（前臂末端短红白光痕）→收臂；镜头固定、原地不跳不摔倒、人物约半屏。",
                "generationMethod": "游戏素材大师 sequence：createSequenceJob → upload firstFrame(1080×1440 纯绿，人物高 780/脚底 1160) → saveSequenceJob(MiniMax-H3 优云智算, 4s, 1080P, promptOptimizer=false) → runSequenceVideo → runSequenceFrames(count=12, 816×1080) → tools/make-miner-patrol-guard.py sheet(340 宽整段单缩放，首帧高→371，并集居中，originX=首帧内容中心/帧宽；终检前满量 despill：g=min(g,max(r,b))，只动绿通道不动 alpha) → WebP q92。",
                "acceptedJobId": "smy71nakt370b34",
                "attempts": [
                    {"jobId": "smy71nakt370b34", "status": "accepted", "note": "12 帧全纯绿边（边框绿 100%）、全程左侧视、人物完整；f00=f01/f09=f10=f11 为起止停顿帧；f02–f08 有独眼黄色扫描锥残光（键后眼周及天线处留少量黄色高光，满量 despill 后 verify：半透明绿度 p95=3.0/max=10、hot=0、边框 alpha=0）与 f04–f06 红白短光痕；按可用候选接收。"},
                    {"jobId": "smy71qvmt7808c7", "status": "discarded", "note": "v2（无眼束提示词）反而从 f01 起出现更大面积黄色扫描锥（键后不透明黄像素 1.5 万 vs v1 约 2 千），弃用；v1 更干净。"},
                ],
                "knownImperfections": [
                    "独眼扫描锥为绿幕中黄绿光，抠像+满量 despill 后眼周/天线仍留少量暖黄色不透明高光（无绿边）；可接受，后续如需可换纯程序化扫描环。",
                    "f00–f01 与 f09–f11 为保持帧，动作实际主要发生在 f02–f08；hitFrame=5 为前伸峰值中心（f04–f06 相同峰值）。",
                ],
            },
        ),
        animation_block(
            STATS / "guard_fist.json",
            {
                "promptSummary": "三次 MiniMax 绿幕提示词均要求：纯 #00FF00/无场景无地面无影子、宽肩守卫单元与首帧一致（方盾+巨拳）、严格左侧视/不转身面向镜头、镜头固定不缩放、原地出拳。",
                "generationMethod": "程序化兜底（非 AI 生成动作）：miner_guard_left.png(448×400, h371) 透明静态图 → 12 帧确定性合成：后坐蓄力(dx +13, squash 0.972) → 前冲(dx -34) → f05 峰值冲击闪光(金白星芒)+暖白速度线 → 收势回位；并集按首帧高 371/底 394/水平居中归一，WebP q92。可重跑：python3 tools/make-miner-patrol-guard.py fallback-fist --source … --frames-dir .evidence/character/battle/fallback_fist_frames --out … --stats … --frame-width 340 --hit 5",
                "acceptedJobId": "procedural:miner_guard_left+12f-lunge-burst-v1",
                "attempts": [
                    {"jobId": "smy71nal18a3be0", "status": "discarded", "note": "v1：f04–f08 模型把守卫转成正面并放大约 1.4×，盾/拳贴边出画（边框非绿 0.91、bbox 全宽），不合格。"},
                    {"jobId": "smy71qvnb26e8ef", "status": "discarded", "note": "v2（锁侧视不转身）：f02 起转正面 3/4，f04–f08 完全正面且全身放大约 1.6×（h 594→930/1080），f06–f09 左右贴边，不合格。"},
                    {"jobId": "smy71vcj627dd7b", "status": "discarded", "note": "v3（首帧人物缩到 520/1440=36%、只动右前臂提示词）：模型仍把首帧直接重画成正面近景（h 964/1080）并裁掉脚底、四边非绿，全部 12 帧不可用。"},
                    {"jobId": "procedural:miner_guard_left+12f-lunge-burst-v1", "status": "accepted", "note": "程序化兜底 12 帧：首帧高 371、全 12 帧底边 394、无贴边、透明底、无绿边；视觉为重拳前冲+冲击闪光，不是 AI 骨骼动作。"},
                ],
                "knownImperfections": [
                    "非 MiniMax 生成动作：是静态左向图整体前冲位移+蓄力压缩+程序化星芒/速度线，不是手臂骨骼出拳；如有生成额度可再用新提示词/换模型重制。",
                ],
            },
        ),
        animation_block(
            STATS / "patrol_info.json",
            {
                "promptSummary": "可选条·未调生成模型（零额度）：程序化雷达扫描施法动作，无提示词。",
                "generationMethod": "程序化光效（非 AI 生成动作）：miner_patrol_left.png(272×400, h371) 透明静态图，原地站定（双脚底边恒 394）+ 头顶雷达盘发射两圈错相青色/暖金扫描弧（半径 9→51px）+ 8 枚数据粒子 + 独眼红色软光脉动；光效收在人物轮廓纵向范围内（不撑高并集），按首帧高 371/底 394/水平居中归一，WebP q92。重跑：python3 tools/make-miner-patrol-guard.py fallback-info --source public/assets/img/character/battle/miner-patrol/miner_patrol_left.png --frames-dir .evidence/character/battle/fallback_info_frames --out public/assets/img/character/battle/miner_patrol_attack_info.webp --stats .evidence/character/battle/stats/patrol_info.json --frame-width 272 --hit 4",
                "acceptedJobId": "procedural:miner_patrol_left+12f-radar-scan-v1",
                "attempts": [
                    {"jobId": "procedural:miner_patrol_left+12f-radar-scan-v1", "status": "accepted", "note": "可选条，程序化光效兜底；f00 纯站姿起势，f01–f09 扫描弧/粒子扩散，f10–f11 淡出回收；hitFrame=4（扫描弧最亮峰值附近，0 起）。"},
                ],
                "knownImperfections": [
                    "非 AI 生成动作：没有举臂骨架，只表现雷达扫描/信息读取光效；按任务『做不了就用程序化光效，不必强求』交付，可按需取舍。",
                ],
            },
        ),
    ]

    manifest = {
        "schema": "avm-miner-patrol-guard-manifest@1",
        "generatedAt": datetime.now().astimezone().isoformat(timespec="seconds"),
        "title": "矿工·巡逻单元 / 矿工·守卫单元 战斗素材清单（由子代理 miner-assets 生成，未改 src/docs）",
        "coordinateContract": {
            "static": {"frameHeight": 400, "figureHeight": 371, "top": 23, "bottom": 394, "centerX": "frameWidth/2", "alphaThreshold": 40},
            "attackStrip": {
                "frames": 12,
                "frameHeight": 400,
                "firstFrameFigureHeight": 371,
                "figureHeightTolerance": 3,
                "bottom": 394,
                "frameMs": 55,
                "originX": "首帧内容 bbox 中心在成品帧中的 x / frameWidth（与 BATTLE_MINER_ATTACKS 的 miner 算法一致）；镜像朝向用 1-originX",
                "layout": "全片一个缩放系数；并集水平居中；并集过高/过宽时整段等比缩小不横裁；总宽必须 <4096（12×340=4080）",
                "facing": "left（横排从左到右 f00..f11，帧宽=frameWidth）",
            },
            "reference": {
                "existingMinerStatic": "public/assets/img/character/battle/miner/miner_{down,up,left,right,down_left,down_right,up_left,up_right}.png = 272×400，bbox 高 371/底 394/中心 135.5–136.0",
                "existingMinerArt": "src/assets/keys.ts BATTLE_MINER_ART.figureHeight=371；BATTLE_MINER_ATTACKS originX=首帧内容中心/帧宽",
                "existingMinerHeads": "public/assets/img/character/battle/heads/miner.png = 128×128 RGBA 圆形透明",
            },
        },
        "generationStack": {
            "image": {"module": "game-material-master/image", "model": "doubao-seedream-5-5-261028", "size": "2048x2048", "count": 2},
            "spriteTurn": {"module": "game-material-master/sprite", "imageMode": "turn", "backend": "minimax", "turnFrameCount": 32},
            "sequence": {"module": "game-material-master/sequence", "model": "MiniMax-H3 优云智算", "duration": 4, "resolution": "1080P", "promptOptimizer": False, "frameCount": 12, "outputFrameSize": [816, 1080]},
            "localTools": {
                "sourcePlate": "python3 tools/make-miner-patrol-guard.py source-plate --input <img.png> --out assets-src/…",
                "firstFramePlate": "python3 tools/make-miner-patrol-guard.py plate --source <left.png> --out .evidence/character/battle/<name>_left_green.png [--height 780 --feet-y 1160]",
                "sheet": "python3 tools/make-miner-patrol-guard.py sheet --skill <patrol.scout|patrol.info> --frames-dir <job>/keyed --out <webp> --stats <json> --job <id> --hit <n> --frame-width <w>",
                "fallbackFist": "python3 tools/make-miner-patrol-guard.py fallback-fist --source … --frames-dir … --out … --stats … --frame-width 340 --hit 5",
                "combine": "python3 tools/make-miner-patrol-guard.py combine --stats <json…> --contact <png>",
                "verify": "python3 tools/make-miner-patrol-guard.py verify --manifest assets-src/character/battle/miner-patrol-guard-manifest.json",
                "manifest": "python3 tools/build-miner-patrol-guard-manifest.py",
                "static": "python3 .dsh/skills/avm-8dir-sprite/scripts/make-static-sprite.py --project <id> --out <dir> --pattern \"<prefix>_{dir}.png\" --frame-size <WxH>",
                "heads": "python3 tools/make-battle-heads.py --only miner_patrol,miner_guard",
            },
        },
        "units": units,
        "heads": {
            "miner_patrol": {
                "file": "public/assets/img/character/battle/heads/miner_patrol.png",
                "source": "public/assets/img/character/battle/miner-patrol/miner_patrol_down.png",
                "crop": "crop_ratio=0.32 / head_band=0.18（瘦长型收紧裁切：crop 119² @(88,23) → 内容 116px）",
                "size": [128, 128],
            },
            "miner_guard": {
                "file": "public/assets/img/character/battle/heads/miner_guard.png",
                "source": "public/assets/img/character/battle/miner-guard/miner_guard_down.png",
                "crop": "默认 crop_ratio=0.40 / head_band=0.22（crop 148² @(162,23) → 内容 116px）",
                "size": [128, 128],
            },
        },
        "animations": animations,
        "discardedGuardJobs": [
            {"jobId": "smy71nal18a3be0", "reason": "v1 中段转正面、放大、贴边出画"},
            {"jobId": "smy71qvnb26e8ef", "reason": "v2 转正面 3/4→正面、放大约 1.6×、f06–f09 贴边"},
            {"jobId": "smy71vcj627dd7b", "reason": "v3 首帧即被重画成正面近景、裁掉脚底、四边非绿"},
        ],
        "discardedPatrolJobs": [
            {"jobId": "smy71qvmt7808c7", "reason": "v2 黄色扫描锥更大（键后残光 1.5 万像素），v1 smy71nakt370b34 更干净"},
        ],
        "optionalInfo": {
            "skill": "patrol.info",
            "file": "public/assets/img/character/battle/miner_patrol_attack_info.webp",
            "built": True,
            "mode": "程序化光效兜底（零生成额度；非 MiniMax 视频动作）",
            "note": "可选条已交付：miner_patrol_attack_info.webp 272×400×12，hitFrame=4，originX 见 animations；可按需接入或忽略。",
        },
        "evidence": {
            "staticPreviewBoard": "可重跑 make-static-sprite 复核；本轮校验见 verify 输出（每张 PNG 边框 alpha=0、h=371、bottom=394、cx=frameWidth/2）",
            "turnBoards": ["/tmp/patrol_candidates.png", "/tmp/guard_candidates.png", "/tmp/patrol_cut8.png", "/tmp/guard_cut8.png", "/tmp/patrol_final8.png", "/tmp/guard_final8.png"],
            "sequenceRawBoards": ["/tmp/patrol_scout_raw_board.png", "/tmp/guard_fist_raw_board.png", "/tmp/patrol_scout_v2_raw_board.png", "/tmp/guard_fist_v2_raw_board.png", "/tmp/guard_fist_v3_raw_board.png"],
            "sequenceFinalBoards": ["/tmp/patrol_scout_final.png", "/tmp/guard_fist_fallback_final.png"],
            "firstFramePlates": [".evidence/character/battle/miner_patrol_left_green.png", ".evidence/character/battle/miner_guard_left_green.png", ".evidence/character/battle/miner_guard_left_green_small.png"],
            "stats": [".evidence/character/battle/stats/patrol_scout.json", ".evidence/character/battle/stats/guard_fist.json", ".evidence/character/battle/stats/patrol_info.json"],
        },
        "rulesFollowed": [
            "只新增 public/assets 素材、assets-src 清单/源图、tools 脚本与 .evidence 证据；未编辑 src/、docs/、test/",
            "未覆盖现有 miner 的 8 向/攻击条/头像",
            "生成 job 全部等待完成后再处理；失败 job 保留在 attempts/discarded 列表",
        ],
    }
    # animations[].file 已是相对仓库路径；units[].files[].file 补成相对仓库路径。
    for unit in manifest["units"].values():
        for item in unit["files"]:
            item["file"] = ("public/assets/img/character/battle/" + item["file"].split("character/battle/")[1]) if "character/battle/" in item["file"] else item["file"]
    for anim in manifest["animations"]:
        if "file" in anim:
            anim["file"] = anim["file"]
    out = args.manifest
    out.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")
    print(f"[manifest] → {out} ({out.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
