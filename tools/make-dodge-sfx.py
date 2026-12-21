#!/usr/bin/env python3
"""合成战斗「闪避」专属音效 `public/assets/audio/sfx/battle_dodge.mp3`。

为什么自合成而不是 AI 生成：这是一记约 0.38s 的短促「嗖/呼」闪身声——
三段带通噪声（低→中→高依次错峰）形成由近到远的空气掠动，再叠一条 520→170Hz
的轻气声滑音给一点重量；没有金属泛音、没有短促敲击瞬态，和命中/背刺/格挡音
明显分开。参数固定可复现，不占生成额度、无第三方素材来源。

运行：`python3 tools/make-dodge-sfx.py`（需要 numpy、ffmpeg/libmp3lame）。
"""
from __future__ import annotations

import math
import shutil
import subprocess
import sys
import tempfile
import wave
from pathlib import Path

import numpy as np

SR = 44100
DURATION = 0.38
SEED = 20261221
TARGET_PEAK_DB = -4.8
OUT = Path(__file__).resolve().parent.parent / "public/assets/audio/sfx/battle_dodge.mp3"


def bandpass(signal: np.ndarray, freq: float, q: float) -> np.ndarray:
    """RBJ 二阶带通（峰值增益 = Q）；直接 I 型差分，纯 numpy 可复现。"""
    w0 = 2.0 * math.pi * freq / SR
    alpha = math.sin(w0) / (2.0 * q)
    cos_w0 = math.cos(w0)
    b0 = alpha
    b1 = 0.0
    b2 = -alpha
    a0 = 1.0 + alpha
    a1 = -2.0 * cos_w0
    a2 = 1.0 - alpha
    b0 /= a0
    b1 /= a0
    b2 /= a0
    a1 /= a0
    a2 /= a0
    out = np.empty_like(signal)
    x1 = x2 = y1 = y2 = 0.0
    for i in range(signal.shape[0]):
        x0 = float(signal[i])
        y0 = b0 * x0 + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
        out[i] = y0
        x2, x1 = x1, x0
        y2, y1 = y1, y0
    return out


def main() -> int:
    if shutil.which("ffmpeg") is None:
        print("需要 ffmpeg", file=sys.stderr)
        return 1
    n = int(SR * DURATION)
    t = np.arange(n) / SR
    rng = np.random.default_rng(SEED)
    noise = rng.standard_normal(n)

    # 三档带通噪声按时间错峰：低档先起、中档最饱满、高档像衣袂/空气被甩在身后。
    # (中心频率 Hz, Q, 峰值时刻 s, 高斯宽度 s, 幅度)
    bands = [
        (420.0, 1.10, 0.038, 0.048, 0.55),
        (1350.0, 1.25, 0.085, 0.058, 0.92),
        (3900.0, 1.00, 0.125, 0.062, 0.36),
    ]
    audio = np.zeros(n)
    for freq, q, center, sigma, amp in bands:
        env = np.exp(-0.5 * ((t - center) / sigma) ** 2)
        audio += amp * env * bandpass(noise, freq, q)

    # 轻气声滑音：从 520Hz 下坠到 170Hz（闪身时「呼」的那口空气），不是钟铃/金属。
    glide_freq = 520.0 * np.exp(-t * 3.8) + 170.0
    phase = 2.0 * math.pi * np.cumsum(glide_freq) / SR
    glide_env = (1.0 - np.exp(-t * 120.0)) * np.exp(-t / 0.085)
    audio += 0.16 * glide_env * np.sin(phase)

    # 首 6ms 淡入、尾 90ms 淡出防爆音。
    fade_in = np.minimum(1.0, t / 0.006)
    fade_out = np.minimum(1.0, (DURATION - t) / 0.09)
    audio *= fade_in * fade_out

    peak = float(np.max(np.abs(audio)))
    if peak > 0:
        audio = audio / peak * (10.0 ** (TARGET_PEAK_DB / 20.0))
    pcm = np.clip(audio * 32767.0, -32768.0, 32767.0).astype(np.int16)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        wav_path = Path(tmp) / "battle_dodge.wav"
        with wave.open(str(wav_path), "wb") as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(SR)
            w.writeframes(pcm.tobytes())
        subprocess.run(
            [
                "ffmpeg", "-hide_banner", "-loglevel", "error", "-y",
                "-i", str(wav_path),
                "-af", "highpass=f=70,alimiter=limit=0.9",
                "-codec:a", "libmp3lame", "-b:a", "128k",
                "-ac", "1", "-ar", str(SR), "-map_metadata", "-1", str(OUT),
            ],
            check=True,
        )
    rms = float(np.sqrt(np.mean(audio ** 2)))
    print(
        f"wrote {OUT} ({OUT.stat().st_size} bytes, {DURATION:.2f}s mono {SR}Hz, "
        f"peak {20 * math.log10(max(1e-9, float(np.max(np.abs(audio))))):.2f} dBFS, "
        f"rms {20 * math.log10(max(1e-9, rms)):.2f} dBFS)"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
