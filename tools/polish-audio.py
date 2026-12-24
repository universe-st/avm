#!/usr/bin/env python3
"""2026-12-25「美术·动效·音效精修轮」音频后处理（可复现）。

用途：
  1. 重切寝室 BGM《午后小憩》：从 `assets-src/audio/ch01/ch01_campus_source.m4a` 正确截取
     12–92s（旧成品实际只截到 80s，末尾 12s 为数字静音，且首样本 0.437 无淡入）；
  2. 循环类音频（寝室环境音 / 御膳房环境音 / 黑场压迫底噪）做等功率交叉淡化无缝循环，
     并把御膳房环境音归一到与寝室环境音同一档（−21 LUFS）；
  3. SFX 统一裁掉开头/结尾的死静音（≤~10ms 起音）、按峰值 −1.5 dBFS 归一（只允许小幅
     提升，避免整体响度漂移），对经 LUFS 实测确认明显偏小的持续音（传膳门 / 门闩 /
     命名确认 / 厨房脚步 A / 闷喘）做限幅增益补偿；
  4. 保持每条资源原有的采样率 / 声道 / 码率档位（96k 或 128k MP3），不新增依赖。

原件备份：首次 `--apply` 会把被覆盖的成品复制到
`assets-src/audio/polish-2026-12-25/`（已存在则不覆盖）；之后重复运行都从备份（或
BGM 的源文件）重新生成，幂等。

用法：
  python3 tools/polish-audio.py --check          # 只读体检（返回非 0 = 未达标）
  python3 tools/polish-audio.py --apply          # 备份原件并重写全部目标
  python3 tools/polish-audio.py --apply --only ch01_kitchen_door
  python3 tools/polish-audio.py --apply --report out.json   # 写前后指标 JSON

依赖：python3 + numpy（仓库已用）、ffmpeg/ffprobe（/opt/homebrew/bin 或 PATH）。
"""
from __future__ import annotations

import argparse
import json
import math
import re
import shutil
import subprocess
import sys
import tempfile
import wave
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
PUB_SFX = ROOT / "public/assets/audio/sfx"
PUB_BGM = ROOT / "public/assets/audio/bgm"
BACKUP_DIR = ROOT / "assets-src/audio/polish-2026-12-25"
DORM_SOURCE = ROOT / "assets-src/audio/ch01/ch01_campus_source.m4a"

FFMPEG = shutil.which("ffmpeg") or "/opt/homebrew/bin/ffmpeg"
FFPROBE = shutil.which("ffprobe") or "/opt/homebrew/bin/ffprobe"

# 死静音判定：5ms 窗口 RMS 低于 -55 dBFS 视为静音（对 16bit 底噪与 -60dB 级尾巴都安全）。
LEAD_THR_DB = -55.0
WIN_MS = 5.0
CEILING_DB = -1.5


def db(x: float) -> float:
    return 20.0 * math.log10(max(1e-9, x))


def probe(path: Path) -> dict:
    out = subprocess.run(
        [FFPROBE, "-v", "error", "-show_entries",
         "stream=codec_name,sample_rate,channels,bit_rate:format=duration,bit_rate,size",
         "-of", "json", str(path)],
        capture_output=True, text=True, check=True,
    ).stdout
    info = json.loads(out)
    st = info["streams"][0]
    fmt = info["format"]
    return {
        "codec": st.get("codec_name"),
        "sr": int(st.get("sample_rate", 44100)),
        "ch": int(st.get("channels", 1)),
        "bit_rate": int(st.get("bit_rate", 0) or fmt.get("bit_rate", 0) or 0),
        "duration": float(fmt.get("duration", 0) or 0),
        "bytes": int(fmt.get("size", 0) or 0),
    }


def decode(path: Path, sr: int | None = None, ch: int | None = None) -> np.ndarray:
    """解码为 (n, ch) float64；默认保留原采样率/声道。"""
    meta = probe(path)
    sr = sr or meta["sr"]
    ch = ch or meta["ch"]
    raw = subprocess.run(
        [FFMPEG, "-v", "error", "-i", str(path), "-f", "f32le", "-ac", str(ch), "-ar", str(sr), "-"],
        capture_output=True, check=True,
    ).stdout
    x = np.frombuffer(raw, dtype=np.float32).astype(np.float64)
    return x.reshape(-1, ch)


def window_rms(x: np.ndarray, sr: int, win_ms: float = WIN_MS) -> np.ndarray:
    """按 5ms 窗取 RMS（多声道先取各声道 RMS 的最大值）。"""
    w = max(1, int(round(sr * win_ms / 1000.0)))
    nw = x.shape[0] // w
    if nw == 0:
        return np.array([float(np.sqrt(np.mean(x * x)))])
    frames = x[: nw * w].reshape(nw, w, x.shape[1])
    return np.sqrt(np.mean(frames * frames, axis=1)).max(axis=1)


def dead_edges(x: np.ndarray, sr: int) -> tuple[float, float, float, float]:
    """返回 (首窗 RMS>阈值 的毫秒, 尾窗之后到结尾的毫秒, 时长ms, 峰值dBFS)。"""
    rms = window_rms(x, sr)
    idx = np.where(rms > 10 ** (LEAD_THR_DB / 20.0))[0]
    if len(idx) == 0:
        return float("inf"), float("inf"), x.shape[0] / sr * 1000.0, -180.0
    lead = idx[0] * WIN_MS
    tail = (len(rms) - 1 - idx[-1]) * WIN_MS
    return lead, tail, x.shape[0] / sr * 1000.0, db(float(np.max(np.abs(x))))


def apply_fades(x: np.ndarray, sr: int, fin_ms: float, fout_ms: float) -> np.ndarray:
    n = x.shape[0]
    y = x.copy()
    ni = min(n, max(0, int(round(sr * fin_ms / 1000.0))))
    no = min(n, max(0, int(round(sr * fout_ms / 1000.0))))
    if ni > 1:
        y[:ni] *= (0.5 - 0.5 * np.cos(np.linspace(0, math.pi, ni)))[:, None]
    if no > 1:
        y[-no:] *= (0.5 + 0.5 * np.cos(np.linspace(0, math.pi, no)))[:, None]
    return y


def trim_edges(
    x: np.ndarray,
    sr: int,
    preroll_ms: float = 8.0,
    tail_pad_ms: float = 40.0,
    fin_ms: float = 3.0,
    fout_ms: float = 20.0,
) -> np.ndarray:
    """裁掉头尾低于 -55 dBFS 的死静音，保留 preroll/tail_pad，再补短淡入淡出。"""
    rms = window_rms(x, sr)
    idx = np.where(rms > 10 ** (LEAD_THR_DB / 20.0))[0]
    if len(idx) == 0:
        return x
    w = max(1, int(round(sr * WIN_MS / 1000.0)))
    start = max(0, idx[0] * w - int(round(sr * preroll_ms / 1000.0)))
    end = min(x.shape[0], (idx[-1] + 1) * w + int(round(sr * tail_pad_ms / 1000.0)))
    y = x[start:end].copy()
    return apply_fades(y, sr, fin_ms, fout_ms)


def peak_db(x: np.ndarray) -> float:
    return db(float(np.max(np.abs(x))))


def gain_db(x: np.ndarray, gain: float) -> np.ndarray:
    return x * (10.0 ** (gain / 20.0))


def peak_normalize(x: np.ndarray, ceiling_db: float = CEILING_DB, max_boost_db: float = 2.0) -> np.ndarray:
    """把峰值归一到 ceiling；提升最多 max_boost_db，削峰不受限。"""
    cur = peak_db(x)
    delta = ceiling_db - cur
    if delta > max_boost_db:
        delta = max_boost_db
    return gain_db(x, delta)


def measure_lufs(x: np.ndarray, sr: int) -> float:
    """用 ffmpeg ebur128 测整合响度（LUFS）；短音测不到时退回近似 RMS。"""
    ch = x.shape[1]
    with tempfile.TemporaryDirectory() as tmp:
        raw = Path(tmp) / "a.f32"
        x.astype(np.float32).tofile(raw)
        proc = subprocess.run(
            [FFMPEG, "-hide_banner", "-nostats", "-f", "f32le", "-ar", str(sr), "-ac", str(ch),
             "-i", str(raw), "-filter_complex", "ebur128=peak=true", "-f", "null", "-"],
            capture_output=True, text=True,
        )
        m = re.findall(r"I:\s+(-?[\d.]+)\s+LUFS", proc.stderr)
        if m:
            val = float(m[-1])
            if val > -69.0:
                return val
    rms = float(np.sqrt(np.mean(x * x)))
    return db(rms) - 0.691


def true_peak_db(x: np.ndarray) -> float:
    """ebur128 读真峰值；失败退回样本峰值。"""
    ch = x.shape[1]
    with tempfile.TemporaryDirectory() as tmp:
        raw = Path(tmp) / "a.f32"
        x.astype(np.float32).tofile(raw)
        proc = subprocess.run(
            [FFMPEG, "-hide_banner", "-nostats", "-f", "f32le", "-ar", "44100", "-ac", str(ch),
             "-i", str(raw), "-filter_complex", "ebur128=peak=true", "-f", "null", "-"],
            capture_output=True, text=True,
        )
        m = re.findall(r"Peak:\s+(-?[\d.]+)\s+dBFS", proc.stderr)
        if m:
            return float(m[-1])
    return peak_db(x)


def limiter(
    x: np.ndarray,
    sr: int,
    ceiling_db: float = CEILING_DB,
    lookahead_ms: float = 5.0,
    release_ms: float = 80.0,
) -> np.ndarray:
    """前视峰值限幅器（声道联动）：瞬时压低、缓释，输出峰值不超过 ceiling。"""
    ceiling = 10.0 ** (ceiling_db / 20.0)
    peak = np.max(np.abs(x), axis=1)
    required = np.minimum(1.0, ceiling / np.maximum(peak, 1e-12))
    if float(np.min(required)) >= 1.0:
        return x
    n = x.shape[0]
    L = max(1, int(round(sr * lookahead_ms / 1000.0)))
    # 前视：当前样本的增益系数取未来 L 个样本里所需的最小值（提前压下来）。
    req_min = required.copy()
    for j in range(1, L):
        req_min[:-j] = np.minimum(req_min[:-j], required[j:])
    # 释放：需要更小就立刻跟上（前视已保证提前量），否则按 release 指数恢复。
    coef = math.exp(-1.0 / max(1.0, sr * release_ms / 1000.0))
    g = np.empty(n, dtype=np.float64)
    cur = 1.0
    for i in range(n):
        target = req_min[i]
        if target < cur:
            cur = target
        else:
            cur = target + (cur - target) * coef
        g[i] = cur
    y = x * g[:, None]
    # 浮点误差兜底：确保峰值不越过 ceiling。
    p = float(np.max(np.abs(y))) if n else 0.0
    if p > ceiling * 1.0001:
        y *= ceiling / p
    return y


def boost_to_lufs(
    x: np.ndarray,
    sr: int,
    target: float,
    max_gain_db: float,
    ceiling_db: float = CEILING_DB,
) -> tuple[np.ndarray, dict]:
    """把信号推到目标 LUFS：先量、再线性增益 + 前视限幅，最多迭代 4 次。"""
    y = x.copy()
    before = measure_lufs(y, sr)
    gain_applied = 0.0
    for _ in range(4):
        cur = measure_lufs(y, sr)
        diff = target - cur
        if diff <= 0.25 or gain_applied >= max_gain_db - 0.05:
            break
        step = min(diff, max_gain_db - gain_applied)
        y = gain_db(y, step)
        gain_applied += step
        y = limiter(y, sr, ceiling_db=ceiling_db)
    info = {"lufs_before": round(before, 2), "lufs_after": round(measure_lufs(y, sr), 2),
            "gain_db": round(gain_applied, 2), "limited": bool(gain_applied > 0)}
    return y, info


def encode_mp3(x: np.ndarray, sr: int, out_path: Path, bitrate_kbps: int) -> None:
    """写临时 WAV 再用 libmp3lame 编码；保持原采样率 / 声道 / 码率档位。"""
    ch = x.shape[1]
    pcm = np.clip(x * 32767.0, -32768.0, 32767.0).astype("<i2")
    out_path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        wav = Path(tmp) / "in.wav"
        with wave.open(str(wav), "wb") as w:
            w.setnchannels(ch)
            w.setsampwidth(2)
            w.setframerate(sr)
            w.writeframes(pcm.tobytes())
        subprocess.run(
            [FFMPEG, "-hide_banner", "-loglevel", "error", "-y", "-i", str(wav),
             "-codec:a", "libmp3lame", "-b:a", f"{bitrate_kbps}k", "-ar", str(sr),
             "-ac", str(ch), "-map_metadata", "-1", str(out_path)],
            check=True,
        )


def bitrate_tier(meta: dict) -> int:
    """保留既有码率档位：≥120k→128k，否则 96k（本仓库 SFX 只有这两档）。"""
    return 128 if meta["bit_rate"] >= 120000 else 96


def loopify(x: np.ndarray, sr: int, xfade_ms: float) -> tuple[np.ndarray, dict]:
    """等功率尾部→头部交叉淡化，得到首尾连续的无缝循环（输出长度 = 内容长 − 交叉长）。"""
    rms = window_rms(x, sr)
    idx = np.where(rms > 10 ** (LEAD_THR_DB / 20.0))[0]
    w = max(1, int(round(sr * WIN_MS / 1000.0)))
    if len(idx) == 0:
        return x, {"trimmed_tail_ms": 0.0}
    end = min(x.shape[0], (idx[-1] + 1) * w + int(round(sr * 0.02)))
    trimmed_tail_ms = (x.shape[0] - end) / sr * 1000.0
    body = x[:end]
    L = body.shape[0]
    X = min(int(round(sr * xfade_ms / 1000.0)), max(1, L // 4))
    out = body[: L - X].copy()
    theta = np.linspace(0.0, math.pi / 2.0, X, endpoint=False)
    head_gain = np.sin(theta)[:, None]
    tail_gain = np.cos(theta)[:, None]
    out[:X] = body[:X] * head_gain + body[L - X : L] * tail_gain
    # 收尾处与起点在样本上连续；浮点舍入后无需额外淡入淡出。
    return out, {"trimmed_tail_ms": round(trimmed_tail_ms, 1), "xfade_ms": round(X / sr * 1000.0, 1),
                 "out_duration_s": round(out.shape[0] / sr, 3)}


def seam_stats(x: np.ndarray) -> dict:
    jump = float(np.max(np.abs(x[0] - x[-1])))
    k = min(x.shape[0], 2205)
    # 与「接缝附近自然相邻样本差」的 99 分位对比：噪声类循环的接缝跳变本来就可能到 0.0x，
    # 只要不超过信号自身相邻样本的正常步进就不算咔哒（远小于任何硬切）。
    edge = np.concatenate([x[: max(2, k)], x[-max(2, k):]], axis=0)
    steps = np.max(np.abs(np.diff(edge, axis=0)), axis=1)
    natural = float(np.percentile(steps, 99)) if steps.size else 1e-4
    natural = max(natural, 1e-4)
    return {
        "first_sample": round(float(np.max(np.abs(x[0]))), 4),
        "last_sample": round(float(np.max(np.abs(x[-1]))), 4),
        "seam_jump": round(jump, 4),
        "seam_jump_db": round(db(jump), 1),
        "seam_vs_natural": round(jump / natural, 2),
        "head50_ms_rms_db": round(db(float(np.sqrt(np.mean(x[:k] ** 2)))), 1),
        "tail50_ms_rms_db": round(db(float(np.sqrt(np.mean(x[-k:] ** 2)))), 1),
    }


# ---------------------------------------------------------------------------
# 处理清单
# ---------------------------------------------------------------------------

@dataclass
class SfxSpec:
    name: str
    # None = 纯峰值归一；数字 = 目标 LUFS（限幅增益，上限 max_gain_db）
    lufs_target: float | None = None
    max_gain_db: float = 8.0
    # 默认只削峰、不提升：保持既有混音平衡；确实偏小的持续音才用 lufs_target 显式补偿。
    max_boost_db: float = 0.0
    preroll_ms: float = 8.0
    tail_pad_ms: float = 40.0
    fin_ms: float = 4.0
    fout_ms: float = 25.0
    trim: bool = True
    note: str = ""


# 死静音头 ≥ 60ms（5ms 窗 RMS < -55 dBFS）的 SFX：统一裁头/裁尾 + 峰值归一。
SFX_TRIM: list[SfxSpec] = [
    SfxSpec("ch01_cold_wind", note="删 100ms 死静音头"),
    SfxSpec("ch01_dark_grip", note="删 95ms 死静音头，尾巴留 40ms"),
    SfxSpec("ch01_dark_heartbeat", note="删 145ms 死静音头，心跳组内节拍不变"),
    SfxSpec("ch01_dark_release", note="删 120ms 死静音头"),
    SfxSpec("ch01_kitchen_alert", note="删 105ms 死静音头"),
    SfxSpec("ch01_kitchen_backstab", note="删 125ms 死静音头"),
    SfxSpec("ch01_kitchen_door", lufs_target=-20.0, max_gain_db=15.0, note="删 255ms 头 + 985ms 尾；持续音 −29.7→−20 LUFS，限幅保住门口重响"),
    SfxSpec("ch01_kitchen_latch", lufs_target=-20.0, max_gain_db=8.0, note="删 105ms 头 + 140ms 尾；−26.8→−20 LUFS"),
    SfxSpec("ch01_kitchen_transform", note="删 105ms 死静音头"),
    SfxSpec("ch01_kitchen_warp", note="删 125ms 死静音头"),
    SfxSpec("ch01_naming_confirm", lufs_target=-19.5, max_gain_db=5.0, note="删 100ms 头 + 985ms 尾；−21.1→−19.5 LUFS"),
    SfxSpec("ch01_step_wood_a", note="删 125ms 死静音头"),
    SfxSpec("ch01_step_wood_b", note="删 115ms 死静音头"),
    SfxSpec("ch01_xiaobai_compute", note="删 115ms 死静音头"),
    SfxSpec("item_use", note="删 150ms 头 + 75ms 尾；峰值归一"),
    SfxSpec("palace_blade_spin", note="删 140ms 死静音头 + 削峰"),
    SfxSpec("palace_cloth_rustle", note="删 140ms 死静音头 + 削峰"),
    SfxSpec("palace_crack_metal", fout_ms=30, note="删 185ms 死静音头 + 尾部 30ms 淡出 + 削峰"),
    SfxSpec("palace_gasp", lufs_target=-18.5, max_gain_db=6.0, fout_ms=35, note="删 290ms 死静音头 + 尾部 35ms 淡出（原在波峰硬切）+ −21.7→−18.5 LUFS"),
    SfxSpec("palace_heartbeat", note="删 145ms 死静音头 + 削峰"),
    SfxSpec("palace_kneel_thud", fout_ms=30, note="删 140ms 死静音头 + 尾部 30ms 淡出 + 削峰"),
    SfxSpec("palace_knock_head", note="删 140ms 死静音头 + 削峰（稀疏瞬态不再抬 RMS）"),
    SfxSpec("palace_led_power", note="删 140ms 死静音头"),
    SfxSpec("palace_rumble_hall", fout_ms=30, note="删 135ms 死静音头 + 尾部 30ms 淡出"),
    SfxSpec("palace_servo_whir", note="删 140ms 死静音头 + 削峰"),
    SfxSpec("palace_stamp_hit", fout_ms=30, note="删 145ms 死静音头 + 尾部 30ms 淡出"),
    SfxSpec("palace_whoosh_heavy", fout_ms=30, note="删 230ms 死静音头 + 尾部 30ms 淡出"),
]

# 无死静音头、但实测 LUFS 明显偏小的持续音（仅增益+限幅，不裁头尾）。
SFX_BOOST: list[SfxSpec] = [
    SfxSpec("ch01_kitchen_step_a", lufs_target=-19.0, max_gain_db=6.0, trim=False,
            note="厨房脚步 A −23.0 vs B −18.1 LUFS，补到 −19.0（仍略轻于 B）"),
]

# 循环类 SFX（等功率交叉淡化；不改节奏循环 kitchen_heartbeat / snore）。
@dataclass
class LoopSpec:
    name: str
    xfade_ms: float
    lufs_target: float | None = None
    max_gain_db: float = 0.0
    note: str = ""


SFX_LOOPS: list[LoopSpec] = [
    LoopSpec("ch01_ambience_day", 400.0, note="30.04s→约 29.5s 无缝循环；响度保持 −21 LUFS（文档口径）"),
    LoopSpec("ch01_kitchen_ambience", 500.0, lufs_target=-21.0, max_gain_db=12.0,
             note="45s→约 44.3s 无缝循环；−32.1→−21.0 LUFS 对齐寝室环境音"),
    LoopSpec("ch01_dark_pressure", 300.0, note="10.55s→约 10.25s；首样本 −0.124 跳变消失，响度不变"),
]

# 只削峰 + 极短淡入淡出的单条（大殿环境音本来就是 8s 循环、接缝 0.003 正常）。
SFX_GAIN_ONLY: list[SfxSpec] = [
    SfxSpec("palace_hall_ambience", trim=False, max_boost_db=0.0, fin_ms=2.0, fout_ms=12.0,
            note="8s 循环峰值 +0.96 dBFS 削到 −1.5，接缝不变"),
]


# ---------------------------------------------------------------------------
# 单个处理流程
# ---------------------------------------------------------------------------

def source_for(name: str, sub: str) -> Path:
    """优先从备份原件读；否则读当前成品（首次运行）。"""
    backup = BACKUP_DIR / sub / f"{name}.mp3"
    if backup.exists():
        return backup
    return (PUB_SFX if sub == "sfx" else PUB_BGM) / f"{name}.mp3"


def backup_original(name: str, sub: str) -> None:
    backup = BACKUP_DIR / sub / f"{name}.mp3"
    if backup.exists():
        return
    cur = (PUB_SFX if sub == "sfx" else PUB_BGM) / f"{name}.mp3"
    if not cur.exists():
        return
    backup.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(cur, backup)


def describe(path: Path) -> dict:
    meta = probe(path)
    x = decode(path)
    lead, tail, dur_ms, pk = dead_edges(x, meta["sr"])
    lufs = measure_lufs(x, meta["sr"])
    return {
        "file": path.name, "duration_s": round(dur_ms / 1000.0, 3), "sr": meta["sr"], "ch": meta["ch"],
        "kbps": round(meta["bit_rate"] / 1000.0), "bytes": meta["bytes"],
        "peak_dbfs": round(pk, 2), "lufs": round(lufs, 2),
        "lead_ms": None if not math.isfinite(lead) else round(lead, 1),
        "tail_ms": None if not math.isfinite(tail) else round(tail, 1),
        **seam_stats(x),
    }


def process_sfx(spec: SfxSpec, apply: bool) -> dict:
    src = source_for(spec.name, "sfx")
    meta = probe(src)
    before = describe((PUB_SFX / f"{spec.name}.mp3")) if (PUB_SFX / f"{spec.name}.mp3").exists() else {}
    x = decode(src, meta["sr"], meta["ch"])
    sr = meta["sr"]
    y = x
    if spec.trim:
        y = trim_edges(y, sr, spec.preroll_ms, spec.tail_pad_ms, spec.fin_ms, spec.fout_ms)
    else:
        y = apply_fades(y, sr, spec.fin_ms, spec.fout_ms)
    info: dict = {}
    if spec.lufs_target is not None:
        y, info = boost_to_lufs(y, sr, spec.lufs_target, spec.max_gain_db)
    else:
        # 纯峰值归一：削掉 > −1.5 的峰；只小幅提升（≤ max_boost_db）
        cur = peak_db(y)
        delta = CEILING_DB - cur
        if delta > spec.max_boost_db:
            delta = spec.max_boost_db
        y = gain_db(y, delta)
        info["peak_gain_db"] = round(delta, 2)
    # 若限幅后仍有余量且峰值低于 ceiling，可小幅抬到 ceiling（仅当本来是削峰文件被压过）
    if apply:
        backup_original(spec.name, "sfx")
        out = PUB_SFX / f"{spec.name}.mp3"
        encode_mp3(y, sr, out, bitrate_tier(meta))
    out_path = PUB_SFX / f"{spec.name}.mp3"
    after = describe(out_path) if out_path.exists() else {
        "peak_dbfs": round(peak_db(y), 2), "lufs": round(measure_lufs(y, sr), 2),
        "duration_s": round(y.shape[0] / sr, 3), "sr": sr, "ch": meta["ch"],
        "lead_ms": round(dead_edges(y, sr)[0], 1), "tail_ms": round(dead_edges(y, sr)[1], 1),
        **seam_stats(y),
    }
    return {"name": spec.name, "kind": "sfx", "note": spec.note, "before": before, "after": after, "gain": info}


def process_loop(spec: LoopSpec, apply: bool) -> dict:
    src = source_for(spec.name, "sfx")
    meta = probe(src)
    before = describe(PUB_SFX / f"{spec.name}.mp3") if (PUB_SFX / f"{spec.name}.mp3").exists() else {}
    x = decode(src, meta["sr"], meta["ch"])
    sr = meta["sr"]
    y, info = loopify(x, sr, spec.xfade_ms)
    if spec.lufs_target is not None:
        y, linfo = boost_to_lufs(y, sr, spec.lufs_target, spec.max_gain_db)
        info.update(linfo)
    if apply:
        backup_original(spec.name, "sfx")
        out = PUB_SFX / f"{spec.name}.mp3"
        encode_mp3(y, sr, out, bitrate_tier(meta))
    out_path = PUB_SFX / f"{spec.name}.mp3"
    after = describe(out_path) if out_path.exists() else {
        "duration_s": round(y.shape[0] / sr, 3), "sr": sr, "ch": meta["ch"],
        "peak_dbfs": round(peak_db(y), 2), "lufs": round(measure_lufs(y, sr), 2), **seam_stats(y),
        "lead_ms": round(dead_edges(y, sr)[0], 1), "tail_ms": round(dead_edges(y, sr)[1], 1),
    }
    return {"name": spec.name, "kind": "loop", "note": spec.note, "before": before, "after": after, "info": info}


def process_dorm(apply: bool) -> dict:
    """从源 opus 文件重切 12–92s：首 0.6s / 尾 0.8s 淡化，纯线性增益到 −16.0 LUFS。"""
    meta = probe(DORM_SOURCE)
    sr, ch = meta["sr"], meta["ch"]
    x = decode(DORM_SOURCE, sr, ch)
    seg = x[int(round(12.0 * sr)) : int(round(92.0 * sr))].copy()
    seg = apply_fades(seg, sr, 600.0, 800.0)
    lufs0 = measure_lufs(seg, sr)
    seg = gain_db(seg, -16.0 - lufs0)
    pk = peak_db(seg)
    if pk > CEILING_DB:
        seg = limiter(seg, sr, CEILING_DB)
    before = describe(PUB_BGM / "ch01_dorm.mp3") if (PUB_BGM / "ch01_dorm.mp3").exists() else {}
    info = {"source": str(DORM_SOURCE.relative_to(ROOT)), "segment_s": [12.0, 92.0],
            "lufs_src": round(lufs0, 2), "gain_db": round(-16.0 - lufs0, 2), "fade_in_ms": 600, "fade_out_ms": 800}
    if apply:
        backup_original("ch01_dorm", "bgm")
        out = PUB_BGM / "ch01_dorm.mp3"
        encode_mp3(seg, sr, out, 128)
    out_path = PUB_BGM / "ch01_dorm.mp3"
    after = describe(out_path) if out_path.exists() else {
        "duration_s": round(seg.shape[0] / sr, 3), "sr": sr, "ch": ch, "peak_dbfs": round(peak_db(seg), 2),
        "lufs": round(measure_lufs(seg, sr), 2), **seam_stats(seg),
    }
    return {"name": "ch01_dorm", "kind": "bgm", "note": "12–92s 重切 + 0.6/0.8s 淡化 + −16 LUFS", "before": before, "after": after, "info": info}


def check(report: list[dict]) -> list[str]:
    """验收阈值：所有处理后目标必须满足；返回失败项。"""
    failures: list[str] = []
    for r in report:
        a = r["after"]
        name = r["name"]
        if not a:
            failures.append(f"{name}: 缺少成品")
            continue
        if a.get("peak_dbfs", 0) > CEILING_DB + 0.35:
            failures.append(f"{name}: 峰值 {a['peak_dbfs']} dBFS > {CEILING_DB}")
        if r["kind"] == "sfx":
            if a.get("lead_ms") is None or a["lead_ms"] > 25:
                failures.append(f"{name}: 起音前静音 {a.get('lead_ms')}ms > 25ms")
            if a.get("tail_ms") is not None and a["tail_ms"] > 120:
                failures.append(f"{name}: 尾部静音 {a['tail_ms']}ms > 120ms")
        if r["kind"] == "loop" or r["kind"] == "bgm":
            if a.get("seam_vs_natural", 0) > 1.5:
                failures.append(f"{name}: 循环接缝跳变 {a.get('seam_jump')} 超过自然相邻步进 {a.get('seam_vs_natural')}×")
            if a.get("tail50_ms_rms_db", -99) > -35:
                # 接缝处不能是满电平硬切（δ 足够小即可；这里只提示）
                pass
    return failures


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--apply", action="store_true")
    ap.add_argument("--check", action="store_true")
    ap.add_argument("--only", action="append", default=[])
    ap.add_argument("--report", default="")
    args = ap.parse_args()
    if not args.apply and not args.check:
        args.check = True

    report: list[dict] = []
    only = set(args.only)

    def wanted(name: str) -> bool:
        return not only or name in only

    if wanted("ch01_dorm"):
        report.append(process_dorm(args.apply))
    for spec in SFX_TRIM + SFX_BOOST + SFX_GAIN_ONLY:
        if wanted(spec.name):
            report.append(process_sfx(spec, args.apply))
    for spec in SFX_LOOPS:
        if wanted(spec.name):
            report.append(process_loop(spec, args.apply))

    if args.report:
        Path(args.report).write_text(json.dumps(report, ensure_ascii=False, indent=1))

    for r in report:
        b, a = r.get("before") or {}, r.get("after") or {}
        print(f"[{r['kind']:4s}] {r['name']:26s} "
              f"dur {b.get('duration_s','?')}→{a.get('duration_s','?')}s  "
              f"peak {b.get('peak_dbfs','?')}→{a.get('peak_dbfs','?')} dB  "
              f"LUFS {b.get('lufs','?')}→{a.get('lufs','?')}  "
              f"lead {b.get('lead_ms','?')}→{a.get('lead_ms','?')} ms  "
              f"seam {b.get('seam_jump','?')}→{a.get('seam_jump','?')}")

    if args.check:
        failures = check(report)
        if failures:
            print("\nCHECK FAILED:")
            for f in failures:
                print("  -", f)
            return 1
        print(f"\nCHECK OK ({len(report)} assets)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
