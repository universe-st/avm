#!/usr/bin/env python3
"""汇总坤宁宫美术/音频素材 → assets-src/kunning/jiangfei-manifest.json（含 sha256/规格/job/prompt/降级记录）。"""
from __future__ import annotations

import hashlib
import json
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
EV = ROOT / ".evidence/kunning-assets"
JOBS = EV / "jobs"
OUT = ROOT / "assets-src/kunning/jiangfei-manifest.json"


def rel(p: Path) -> str:
    return str(p.relative_to(ROOT))


def file_info(p: Path) -> dict:
    p = ROOT / p if not p.is_absolute() else p
    b = p.read_bytes()
    return {"path": rel(p), "bytes": len(b), "sha256": hashlib.sha256(b).hexdigest()}


def load_ev(name: str):
    return json.loads((EV / name).read_text())


def job(name: str):
    return json.loads((JOBS / name).read_text())


def main() -> None:
    portrait_qa = load_ev("portrait-qa.json")
    static_qa = load_ev("jiangfei-static-qa.json")
    walk_report = load_ev("walk-report.json")
    attack_report = load_ev("attack-report.json")
    head_qa = load_ev("head-qa.json")
    stage_qa = load_ev("stage-qa.json")
    edict_qa = load_ev("edict-qa.json")
    audio = load_ev("audio-stats.json")
    raw_audio = load_ev("raw-audio-analysis.json")

    img_portrait = job("image-imy8q8q22f92d37.json")
    img_stage = job("image-imy8q8q29856e31.json")
    img_edict = job("image-imy8q8q2f23b155.json")
    img_q = job("image-imy8qdd6xd4eb80.json")
    sprite = job("sprite-pmy8qfxxe036485.json")
    seq_feng = job("sequence-smy8qqvk35266d5.json")
    seq_yizhi = job("sequence-smy8qqvkadac8e6.json")
    seq_yizhi_v2 = job("sequence-smy8r36obcd1383.json")
    music = job("music-amy8q9b4w07cc6c.json")
    sfx_jobs = {
        "kunning_water_chime": job("sfx-fmy8q9yfof4dffa.json"),
        "kunning_heart_form": job("sfx-fmy8q9yfz6de3b3.json"),
        "kunning_barrier_shatter": job("sfx-fmy8q9yg85f6d6c.json"),
        "kunning_gate_open": job("sfx-fmy8q9ygef78460.json"),
    }

    # ---------- portrait ----------
    portrait_file = ROOT / "public/assets/img/character/ch01/portrait_jiangfei.png"
    portrait = {
        **portrait_qa,
        **file_info(portrait_file),
        "jobId": img_portrait["id"],
        "model": img_portrait["settings"].get("model"),
        "sourceCandidate": ".evidence/kunning-assets/portrait-candidate-00.png",
        "sourceCandidate01": ".evidence/kunning-assets/portrait-candidate-01.png",
        "sourceCandidates": [file_info(EV / "portrait-candidate-00.png"), file_info(EV / "portrait-candidate-01.png")],
        "prompt": img_portrait["prompt"],
        "promptFile": ".evidence/kunning-assets/jobs/image-imy8q8q22f92d37.json",
        "refs": [r.get("name") for r in img_portrait.get("refs", [])],
        "settings": img_portrait["settings"],
        "keying": img_portrait.get("keying"),
        "script": "tools/make-jiangfei-portrait.py",
        "postProcess": "alpha>=8 bbox → zero transparent RGB → LANCZOS → 低 alpha≤64 近白噪点清除 → 720×900 顶部对齐居中；低 alpha 白边像素清零",
        "previews": [".evidence/kunning-assets/preview-portrait-dark.png", ".evidence/kunning-assets/preview-portrait-light.png", ".evidence/kunning-assets/preview-portrait-checker.png", ".evidence/kunning-assets/preview-portrait.png"],
        "qaPass": portrait_qa["pass"],
    }

    # ---------- static ----------
    static_dirs = ["down", "up", "left", "right", "down_left", "down_right", "up_left", "up_right"]
    static = {
        "frameWidth": 320,
        "frameHeight": 400,
        "targetFigureHeight": 371,
        "targetBottom": 394,
        "qaPass": static_qa["pass"],
        "sourceWorkflow": "Seedream 5.5 native-alpha 2048² Q-chibi → pure #00FF00 plate 80% height (tools/kunning-assets/prep_turn_source.py) → sprite project pmy8qfxxe036485 turn video (32 frames) → manual setTurnPicks/cutTurnFrames → avm-8dir-sprite make-static-sprite.py (320x400) → despill-static full",
        "spriteProjectId": sprite["id"],
        "turnVideoTaskId": sprite["turn"]["video"].get("taskId"),
        "turnVideoFile": "assets-src/kunning/jiangfei/raw/turn/turn.mp4",
        "turnPicks": {"front": 0, "downRight": 7, "right": 9, "upRight": 12, "back": 16, "upLeft": 20, "left": 25, "downLeft": 27},
        "turnPickNote": "up_right 最终未采用 f12（更像右正侧），改为 up_left 水平镜像，与 walk_up_right 同源；其余 7 向均为 turn 视频真实截帧",
        "qSource": {
            "jobId": img_q["id"],
            "model": img_q["settings"].get("model"),
            "selectedCandidate": "assets-src/kunning/jiangfei/raw/q-source-candidate-01.png",
            "rawCandidates": [file_info(ROOT / "assets-src/kunning/jiangfei/raw/q-source-candidate-00.png"), file_info(ROOT / "assets-src/kunning/jiangfei/raw/q-source-candidate-01.png")],
            "plate": {**file_info(ROOT / "assets-src/kunning/jiangfei/turn_source_green.png"), "figureBox": [590, 205, 1457, 1843], "figureHeight": 1638, "heightFraction": 0.7998, "background": "#00FF00"},
            "prompt": img_q["prompt"],
            "refs": [r.get("name") for r in img_q.get("refs", [])],
            "settings": img_q["settings"],
        },
        "directions": {
            d: {
                **static_qa["directions"][d],
                **file_info(ROOT / f"public/assets/img/character/kunning/jiangfei/jiangfei_{d}.png"),
                "mirrored": d == "up_right",
                "mirrorOf": "up_left" if d == "up_right" else None,
                "turnPick": None if d == "up_right" else {"down": "front:0", "down_left": "downLeft:27", "down_right": "downRight:7", "left": "left:25", "right": "right:9", "up": "back:16", "up_left": "upLeft:20"}.get(d),
            }
            for d in static_dirs
        },
    }

    # ---------- walk ----------
    walk_dirs = {}
    for r in walk_report:
        p = ROOT / r["file"]
        walk_dirs[r["dir"]] = {
            "file": r["file"],
            **file_info(p),
            "frameCount": r["frameCount"],
            "frameWidth": r["frameWidth"],
            "frameHeight": r["frameHeight"],
            "sheet": r["sheet"],
            "cycle": r["cycle"],
            "seam": r["seam"],
            "adjacentDiff": r["adjacentDiff"],
            "mirroredHorizontally": r["mirroredHorizontally"],
            "mirrorNote": r["mirrorNote"],
            "realWalkVideo": not r["mirroredHorizontally"],
            "videoKey": r["videoKey"],
            "greenFrameCount": r["greenFrameCount"],
            "totalFrames": r["totalFrames"],
            "placement": r["meta"],
            "measured": r["measured"],
            "cells": r["cells"],
        }
    walk = {
        "frameCount": 18,
        "frameWidth": 224,
        "frameHeight": 400,
        "sheetWidth": 4032,
        "maxTextureLimit": 4096,
        "webpQuality": 92,
        "script": "tools/kunning-assets/build_walk_sheets.py",
        "pipeline": "768² decode → strict bright-#00FF00 frame filter → green soft key + eg.prepare components/decontaminate → 18-frame gait cycle search (lag 20–40) + seam refine → union bbox single scale to 371 / bottom 394 / cx 160 → scale-trend clamp ±12% → full despill → WebP q92",
        "spriteProjectId": sprite["id"],
        "videoTaskIds": {k: v.get("taskId") for k, v in sprite["videos"].items()},
        "rawVideos": {k: f"assets-src/kunning/jiangfei/raw/walk/{k}.mp4" for k in ["front", "back", "left", "right", "downLeft", "downRight", "upLeft", "upRight"]},
        "directions": walk_dirs,
    }

    # ---------- attack / cast strips ----------
    strips = {}
    for rep in attack_report["strips"]:
        name = rep["name"]
        strips[name] = {
            **{k: rep[k] for k in ("label", "jobId", "file", "bytes", "frameCount", "frameWidth", "frameHeight", "frameMs", "sheet", "hitFrame", "originX", "originXMirrored", "bodyCenterX", "placement", "measured", "promptTitle", "note", "rawArchive")},
            **file_info(ROOT / rep["file"]),
            "sourceJobId": rep["jobId"],
            "cells": rep["cells"],
            "evidence": [f".evidence/kunning-assets/{'attack_fengxiu' if name == 'attack_fengxiu' else 'cast_yizhi'}-report.json", ".evidence/kunning-assets/attack-contact.png"],
        }
    strips["attack_fengxiu"]["prompt"] = seq_feng["prompt"]
    strips["attack_fengxiu"]["sourceVideoTaskId"] = seq_feng["video"].get("taskId")
    strips["cast_yizhi"]["prompt"] = seq_yizhi["prompt"]
    strips["cast_yizhi"]["sourceVideoTaskId"] = seq_yizhi["video"].get("taskId")
    strips["cast_yizhi"]["rejectedRetry"] = {
        "jobId": seq_yizhi_v2["id"],
        "videoTaskId": seq_yizhi_v2["video"].get("taskId"),
        "reason": "compact-glow retry rendered palace hall background in f00-f10, only f11 pure green; discarded (kept in raw/attack_yizhi_v2_rejected)",
        "prompt": seq_yizhi_v2["prompt"],
    }
    attack = {
        "files": {
            "fengxiu": "public/assets/img/character/kunning/jiangfei/attack_fengxiu.webp",
            "yizhi": "public/assets/img/character/kunning/jiangfei/cast_yizhi.webp",
        },
        "note": "第二技能按契约输出为 cast_yizhi.webp（不存在 attack_yizhi.webp）；两条均 12 帧 × 340×400，frameMs=55，总宽 4080 ≤ 4096，WebP q92；首帧站立基准 371/底 394/无贴边见各条 measured。",
        "sequenceSettings": seq_feng.get("settings"),
        "sequencePlate": {"file": ".evidence/kunning-assets/plates/fengxiu_left_green.png", "size": [1080, 1440], "figureHeight": 780, "feetY": 1160, "centerX": 600, "fromStatic": "public/assets/img/character/kunning/jiangfei/jiangfei_left.png"},
        "strips": strips,
    }

    # ---------- head / stage / clue ----------
    head = {**head_qa, **file_info(ROOT / "public/assets/img/character/battle/heads/head_jiangfei.png"), "preview": ".evidence/kunning-assets/head-preview.png", "script": "tools/kunning-assets/build_head.py"}
    stage = {**stage_qa, "file": "public/assets/img/battle/ch01/kunning_court.webp", **file_info(ROOT / "public/assets/img/battle/ch01/kunning_court.webp"), "jobId": img_stage["id"], "model": img_stage["settings"].get("model"), "sourceCandidates": [file_info(EV / "stage-candidate-00.png"), file_info(EV / "stage-candidate-01.png")], "selectedSource": ".evidence/kunning-assets/stage-candidate-00.png", "prompt": img_stage["prompt"], "settings": img_stage["settings"], "script": "tools/kunning-assets/build_stage.py", "previews": [".evidence/kunning-assets/stage-preview.png", ".evidence/kunning-assets/stage-safe-zone.png", ".evidence/kunning-assets/preview-stage-edict.png"]}
    clue = {**edict_qa, "file": "public/assets/img/kunning/edict_clue.png", **file_info(ROOT / "public/assets/img/kunning/edict_clue.png"), "jobId": img_edict["id"], "model": img_edict["settings"].get("model"), "sourceCandidates": [file_info(EV / "edict-candidate-00.png"), file_info(EV / "edict-candidate-01.png")], "selectedSource": ".evidence/kunning-assets/edict-candidate-01.png", "prompt": img_edict["prompt"], "settings": img_edict["settings"], "script": "tools/kunning-assets/build_edict.py", "postProcess": "上半部 AI 伪书法区 y110–590 以 radius11 高斯模糊 + feather42 羽化（去乱码字形）；爱心/水花区域零改动；LANCZOS 缩到 640×800 PNG", "previews": [".evidence/kunning-assets/edict-board.png", ".evidence/kunning-assets/preview-stage-edict.png"]}

    # ---------- BGM ----------
    gen = music["generations"][0]
    songs = {s["id"]: s for s in music["songs"]}
    chosen_song = "087b6ef0-161d-4715-8da2-a46f4ae1e32d"
    bgm = {
        "file": "public/assets/audio/bgm/ch01_kunning_boss.mp3",
        **file_info(ROOT / "public/assets/audio/bgm/ch01_kunning_boss.mp3"),
        "sourceArchives": [file_info(ROOT / "assets-src/audio/ch01_kunning_boss_source.mp3"), file_info(ROOT / "assets-src/audio/ch01_kunning_boss_source_raw.m4a")],
        "musicJobId": music["id"],
        "generationId": gen["id"],
        "engine": "suno",
        "model": "chirp-v6",
        "requestParams": gen["request"],
        "prompt": music["source"]["prompt"],
        "note": music["source"].get("note"),
        "title": "小皇帝的心事",
        "instrumental": True,
        "songs": [{"id": s["id"], "title": s.get("title"), "duration": s.get("duration"), "audioUrl": s.get("audioUrl"), "localFile": s.get("localFile"), "tags": s.get("tags"), "selected": s["id"] == chosen_song} for s in music["songs"]],
        "selectedSongId": chosen_song,
        "selectionBasis": "Suno 返回 2 首：A(song-e2573f8f, 114.0s, centroid 562Hz, LRA 2.3, 104.8 BPM) vs B(song-087b6ef0, 114.8s, centroid 618Hz, LRA 4.0, 103.4 BPM)；选 B：BPM 更贴近 100–112/104 目标、中频更明亮（500–2k 占 58.9%）更贴合琵琶/古筝/笛子/木鱼；无人工试听，仅客观指标选优（auto 审核）",
        "rawCandidateAnalysis": raw_audio.get(".evidence/kunning-assets/music/songA.m4a"), "rawCandidateAnalysisB": raw_audio.get(".evidence/kunning-assets/music/songB.m4a"),
        "rawCandidates": [file_info(EV / "music/songA.m4a"), file_info(EV / "music/songB.m4a")],
        "referenceSong": {"title": "小皇帝的早朝", "jobId": "amwh4v9l6c392d6", "engine": "suno", "model": "chirp-v6", "bpm": 116, "source": "~/.dsh/game-material-master/music-jobs/amwh4v9l6c392d6/job.json"},
        "variationMethod": "无音频 cover/参考音频输入（Suno custom 仅 prompt）；以同题材/同五声宫廷喜剧风格 + 变调版设定（104 BPM、3/4 圆舞感、心跳轻鼓、琵琶轮指/古筝/笛子/木鱼）重新生成，不保证与原曲同旋律动机",
        "mastering": {"trim": audio["bgm"]["trim"], "loudnormPass1": audio["bgm"]["loudnormPass1"], "loudnormRetries": audio["bgm"]["loudnormRetries"], "ffmpeg": "atrim → asetpts → afade in 0.01 → afade out 1.5 → loudnorm I=-16 TP=-1 LRA=7 2-pass → libmp3lame -b:a 128k -ar 48000 -ac 2 -write_xing 0 (CBR)", "script": "tools/kunning-assets/process_audio.py"},
        "outputProbe": audio["bgm"]["outputProbe"],
        "outputLoudness": audio["bgm"]["outputLoudness"],
        "outputPeakRms": audio["bgm"]["outputPeakRms"],
        "preview": ".evidence/kunning-assets/preview-bgm.png",
        "waveformEvidence": ".evidence/kunning-assets/preview-bgm.png",
    }

    # ---------- SFX ----------
    sfx = {}
    sfx_map = {"kunning_water_chime": "fmy8q9yfof4dffa", "kunning_heart_form": "fmy8q9yfz6de3b3", "kunning_barrier_shatter": "fmy8q9yg85f6d6c", "kunning_gate_open": "fmy8q9ygef78460"}
    for name, jid in sfx_map.items():
        s = audio["sfx"][name]
        j = sfx_jobs[name]
        sfx[name] = {
            **s,
            **file_info(ROOT / s["output"]),
            "jobId": jid,
            "takeId": j["takes"][0]["id"] if j.get("takes") else None,
            "rawTake": f"~/.dsh/game-material-master/sfx-jobs/{jid}/{j['takes'][0]['file']}" if j.get("takes") else None,
            "rawTakeEvidence": s["raw"],
            "model": "seed-audio-1.0 (Volcengine Seed-Audio)",
            "prompt": j["prompt"],
            "settings": j["settings"],
            "reviewMode": j.get("reviewMode"),
            "usedAiTake": True,
            "fallback": False,
            "postProcess": "atrim 去头尾静音 → fade in/out → gain 归一化到峰值 -4 dBFS → alimiter 0.85 → mono 24kHz libmp3lame 112k CBR",
            "script": "tools/kunning-assets/process_audio.py",
        }

    manifest = {
        "schema": "avm-kunning-assets-manifest-v1",
        "name": "坤宁宫美术/音频素材（蒋妃立绘/八向/行走/战斗帧条/BGM/SFX/舞台/手谕/头像）",
        "generatedAt": datetime.now().astimezone().isoformat(timespec="seconds"),
        "repo": str(ROOT),
        "tool": "game_material image/sprite/sequence/music/sfx (DSH game-material-master) + local deterministic Pillow/numpy/ffmpeg post-processing",
        "contractNote": {
            "portrait": "public/assets/img/character/ch01/portrait_jiangfei.png",
            "attackFengxiu": "public/assets/img/character/kunning/jiangfei/attack_fengxiu.webp",
            "castYizhi": "public/assets/img/character/kunning/jiangfei/cast_yizhi.webp（契约文件名；不产出 attack_yizhi.webp）",
            "walkPattern": "public/assets/img/character/kunning/jiangfei/walk_{down,up,left,right,down_left,down_right,up_left,up_right}.webp",
            "staticPattern": "public/assets/img/character/kunning/jiangfei/jiangfei_{down,up,left,right,down_left,down_right,up_left,up_right}.png",
            "head": "public/assets/img/character/battle/heads/head_jiangfei.png",
            "arena": "public/assets/img/battle/ch01/kunning_court.webp",
            "clue": "public/assets/img/kunning/edict_clue.png",
            "bgm": "public/assets/audio/bgm/ch01_kunning_boss.mp3",
            "sfx": "public/assets/audio/sfx/kunning_{water_chime,heart_form,barrier_shatter,gate_open}.mp3",
        },
        "jobIds": {
            "image": {"portrait": "imy8q8q22f92d37", "arena": "imy8q8q29856e31", "edict": "imy8q8q2f23b155", "qChibiSource": "imy8qdd6xd4eb80"},
            "spriteProject": "pmy8qfxxe036485",
            "spriteTurnVideoTask": sprite["turn"]["video"].get("taskId"),
            "spriteWalkVideoTasks": {k: v.get("taskId") for k, v in sprite["videos"].items()},
            "sequence": {
                "attack_fengxiu": {"jobId": seq_feng["id"], "videoTaskId": seq_feng["video"].get("taskId"), "frames": 12, "status": "used"},
                "cast_yizhi": {"jobId": seq_yizhi["id"], "videoTaskId": seq_yizhi["video"].get("taskId"), "frames": 12, "status": "used (anchored-scale + ellipse glow mask)"},
                "cast_yizhi_v2_rejected": {"jobId": seq_yizhi_v2["id"], "videoTaskId": seq_yizhi_v2["video"].get("taskId"), "frames": 12, "status": "rejected: palace background in f00-f10"},
            },
            "music": {"jobId": music["id"], "generationId": gen["id"], "selectedSongId": chosen_song, "songs": [s["id"] for s in music["songs"]]},
            "sfx": {name: {"jobId": jid, "takeId": sfx_jobs[name]["takes"][0]["id"], "exportPath": f"~/.dsh/game-material-master/sfx-jobs/{jid}/out/"} for name, jid in sfx_map.items()},
        },
        "portrait": portrait,
        "static": static,
        "walk": walk,
        "attack": attack,
        "head": head,
        "arena": stage,
        "clue": clue,
        "bgm": bgm,
        "sfx": sfx,
        "previews": [
            ".evidence/kunning-assets/preview-portrait.png",
            ".evidence/kunning-assets/preview-portrait-dark.png",
            ".evidence/kunning-assets/preview-portrait-light.png",
            ".evidence/kunning-assets/preview-portrait-checker.png",
            ".evidence/kunning-assets/preview-jiangfei-sprites.png",
            ".evidence/kunning-assets/preview-fx-sfx.png",
            ".evidence/kunning-assets/preview-bgm.png",
            ".evidence/kunning-assets/preview-stage-edict.png",
            ".evidence/kunning-assets/walk-contact.png",
            ".evidence/kunning-assets/attack-contact.png",
            ".evidence/kunning-assets/static-board.png",
            ".evidence/kunning-assets/turn-contact.png",
            ".evidence/kunning-assets/turn-selected-final.png",
            ".evidence/kunning-assets/head-preview.png",
            ".evidence/kunning-assets/edict-board.png",
            ".evidence/kunning-assets/stage-safe-zone.png",
        ],
        "evidenceDir": ".evidence/kunning-assets",
        "fallbacksAndDeviations": [
            "static up_right：turn 截帧 f12 视感更接近右正侧；最终改为 up_left 水平镜像（与 walk_up_right 同源），保证站/走一致；turn 原 32 帧与 raw images 留档 raw/turn/。",
            "walk right：right.mp4 仅前 0.75s 为纯亮绿 #00FF00（frame_bg_stats 严格阈值后仅 ~17–18 帧可用），0.75s 后背景变暗绿(0,217,55)（软键会留半透明底）；最终 walk_right = left 真实行走视频逐帧水平镜像（left 为真实 AI 行走）。",
            "walk up_right：upRight.mp4 从右侧脸逐渐转到正背，朝向不符；最终 = up_left 真实行走视频逐帧水平镜像。",
            "walk up：back.mp4 前两次生成背景崩坏（第 1 次前 0.4s 纯绿后变宫室；第 2 次仅首帧纯绿）；第 3 次改用简洁纯绿摄影棚 prompt 重抽成功，全 5s 纯绿、真实 AI 背面小步行走；仅重抽此方向 2 次，其余方向未重抽。",
            "walk down：front.mp4 约 1.9s 后背景由纯绿变成米色宫殿；build_walk_sheets 只取纯亮绿帧（green_ok 严格判定），down 周期取自 frames 5..27，真实 AI 行走。",
            "walk up 为并集宽度受限（union 374×624 → 220×367，margin 2）：首帧 360h/390bottom，整体 357–365h / 390–394bottom，无贴边；其余 6 个真实/镜像方向首帧 364–371h，底边 391–394。",
            "attack_fengxiu：并集 560×589 宽受限，单缩放 336×353（margin 2），首帧 353h / 底 394（≈371 的 95%），hitFrame=3，originX=0.71（起手式脚底/身体中心在帧内 x=241.4/340）。",
            "cast_yizhi：v1（smy8qqvkadac8e6）12 帧纯绿幕、动作/光效完整，但光环 union 790×853，若按并集单缩放首帧仅 252px 高/底 362；重抽 v2（smy8r36obcd1383，收小光效）得到宫殿背景（f00–f10 非绿幕）弃用并存档。最终改用『固定锚定单缩放（raw 首帧角色 588px → 371px，脚底 394，中心 170）+ 椭圆羽化光效窗（内 0.88/外 0.965，2px 边清空）』：首帧 371h/394bottom，整体角色 367–395h / 底 394–398（底 398 为光晕），无贴边、绿主导像素 0、边框 alpha 0；hitFrame=4，originX=0.5。非并集 fit，已如实记录。",
            "portrait：选用候选 00（img-00，居中完整、两侧留 58/59px）；后处理按 alpha>=8 裁边、清零透明 RGB 后 LANCZOS、清 alpha≤64 近白过冲像素；720×900 RGBA 四角 alpha=0、绿主导 0、低 alpha 近白 0、bbox(58,1,661,887)、内容 603×886。",
            "edict_clue：选用候选 01（img-01，爱心/水花最清晰）；原图上半部 AI 伪毛笔字被 r=11 高斯+feather42 局部柔化（去乱码字形），爱心/水花像素零改动（diff=0）；640×800 RGB PNG。",
            "arena：选用候选 00（img-00，六狮泉池夹道/中央干净）；原图 1440×2560 → 720×1280，sat0.90、brightness0.80、暗角0.24、安全区外走廊带柔和压暗0.17；安全区 x80..640,y600..1160（560×560）内无人物/文字/高对比物件，仅宫砖地面；WebP q92 182,512B。",
            "BGM：Suno chirp-v6 仅文本 prompt（无音频 cover 参考），不是原曲旋律的严格变奏；按同题材/五声宫廷喜剧+104BPM 3/4 圆舞感重新生成；2 首候选用客观音频指标选 B（103.4 BPM、中频明亮、LRA 4.0），无人工试听；母带 -16.4 LUFS / TP -2.5 dBFS / 128kbps CBR / 48kHz 立体声 / 113.952s / 1,823,481B；首尾静音 trim 0.232–114.14s、10ms 淡入/1.5s 淡出。",
            "SFX：4 条全部使用真实 Seed-Audio take（无程序化兜底）；water_chime 原始 2.53s（双声+尾音）裁成 1.368s（目标约 1.0s 略长）；heart_form 1.92s、barrier_shatter 1.272s、gate_open 1.92s；输出 mono 24kHz 112kbps CBR MP3，峰值 -3.0/-3.3/-4.4/-3.0 dBFS，均值/积分响度见 audio-stats.json；仅客观波形/频谱检查，无人工试听。",
            "所有图片/音乐/视频/音效均由 AI 生成（Seedream 5.5、MiniMax-H3、Suno chirp-v6、Seed-Audio 1.0），仅做本地几何/裁边/抠像/去污/调色/模糊/裁静音/响度等确定性后处理；无手绘重画。",
        ],
    }

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")
    print("wrote", OUT, OUT.stat().st_size, "bytes")


SFX_RAW_NAME = {}
if __name__ == "__main__":
    main()
