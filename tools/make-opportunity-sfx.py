#!/usr/bin/env python3
"""合成「可偷袭」提示音 `public/assets/audio/sfx/ui_opportunity.mp3`。

为什么自己合成而不是 AI 生成：这是一记 0.55s 的两音上行叮铃（E6 → B6，带少量泛音与高音闪烁），
参数全部可复现，不占生成额度、没有第三方授权问题。
运行：`python3 tools/make-opportunity-sfx.py`（需要 numpy、ffmpeg/libmp3lame）。
"""
from __future__ import annotations

import math
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np

SR = 44100
DURATION = 0.55
OUT = Path(__file__).resolve().parent.parent / "public/assets/audio/sfx/ui_opportunity.mp3"


def bell(freq: float, t0: float, tau: float, amp: float, length: int) -> np.ndarray:
    """带少量二/三次泛音的钟铃音：快起音 + 指数衰减。"""
    t = np.arange(length) / SR - t0
    env = np.where(t >= 0, (1 - np.exp(-np.maximum(t, 0) * 900)) * np.exp(-np.maximum(t, 0) / tau), 0.0)
    phase = 2 * math.pi * freq * np.maximum(t, 0)
    wave = np.sin(phase) + 0.32 * np.sin(2 * phase) * np.exp(-t / (tau * 0.55)) + 0.12 * np.sin(3 * phase) * np.exp(-t / (tau * 0.4))
    return amp * env * wave


def main() -> int:
    if shutil.which("ffmpeg") is None:
        print("需要 ffmpeg", file=sys.stderr)
        return 1
    n = int(SR * DURATION)
    audio = np.zeros(n)
    # 一记明亮的五度上行：E6 (1318.51Hz) → B6 (1975.53Hz)，第二音略轻、尾巴更长。
    audio += bell(1318.51, 0.004, 0.085, 0.85, n)
    audio += bell(1975.53, 0.085, 0.13, 0.7, n)
    # 高音闪烁与低频托底，避免手机外放只剩尖细一根线。
    audio += bell(2637.02, 0.12, 0.09, 0.16, n)
    audio += bell(659.26, 0.004, 0.06, 0.22, n)
    # 首尾 4ms / 60ms 淡出，防爆音。
    fade_in = np.minimum(1.0, np.arange(n) / (SR * 0.004))
    fade_out = np.minimum(1.0, (n - 1 - np.arange(n)) / (SR * 0.06))
    audio *= fade_in * fade_out
    peak = float(np.max(np.abs(audio)))
    if peak > 0:
        audio = audio / peak * (10 ** (-3.5 / 20))
    pcm = np.clip(audio * 32767, -32768, 32767).astype(np.int16)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        wav_path = Path(tmp) / "ui_opportunity.wav"
        import wave

        with wave.open(str(wav_path), "wb") as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(SR)
            w.writeframes(pcm.tobytes())
        subprocess.run(
            [
                "ffmpeg", "-hide_banner", "-loglevel", "error", "-y",
                "-i", str(wav_path), "-codec:a", "libmp3lame", "-b:a", "128k",
                "-ac", "1", "-ar", str(SR), "-map_metadata", "-1", str(OUT),
            ],
            check=True,
        )
    print(f"wrote {OUT} ({OUT.stat().st_size} bytes, peak {20 * math.log10(max(1e-9, float(np.max(np.abs(audio))))):.2f} dBFS)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
