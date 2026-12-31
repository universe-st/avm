#!/usr/bin/env python3
"""坤宁宫 Boss 曲客观分析（纯本地 numpy + ffmpeg，无第三方音频分析依赖）。

用法：
  python3 tools/kunning-assets/analyze_bgm.py <audio> [<audio> ...] [--json out.json] [--plot out.png]
"""
from __future__ import annotations

import json
import re
import subprocess
import sys
from pathlib import Path

import numpy as np

SR = 22050
N_FFT = 1024
HOP = 256


def decode(path: Path, sr: int = SR, channels: int = 1) -> np.ndarray:
    raw = subprocess.check_output(
        ["ffmpeg", "-v", "error", "-i", str(path), "-ac", str(channels), "-ar", str(sr), "-f", "f32le", "-"]
    )
    return np.frombuffer(raw, dtype=np.float32).reshape(-1, channels)


def ffprobe(path: Path) -> dict:
    out = subprocess.check_output(
        [
            "ffprobe", "-v", "error", "-show_entries",
            "format=duration,bit_rate,size,format_name:stream=codec_name,sample_rate,channels,bit_rate",
            "-of", "json", str(path),
        ],
        text=True,
    )
    d = json.loads(out)
    fmt, st = d["format"], d["streams"][0]
    return {
        "durationSec": round(float(fmt["duration"]), 3),
        "bitrateKbps": round(float(fmt.get("bit_rate", 0)) / 1000, 1),
        "bytes": int(fmt.get("size", path.stat().st_size)),
        "format": fmt.get("format_name"),
        "codec": st.get("codec_name"),
        "sampleRate": int(st.get("sample_rate", 0)),
        "channels": int(st.get("channels", 0)),
        "streamBitrateKbps": round(float(st.get("bit_rate", 0)) / 1000, 1) if st.get("bit_rate") else None,
    }


def loudness(path: Path) -> dict:
    p = subprocess.run(
        ["ffmpeg", "-hide_banner", "-nostats", "-i", str(path), "-filter_complex", "ebur128=peak=true", "-f", "null", "-"],
        capture_output=True, text=True,
    )
    txt = p.stderr
    summary = txt[txt.rfind("Summary:"):] if "Summary:" in txt else txt

    def grab(label: str, block: str) -> float | None:
        m = re.search(rf"{label}:\s*(-?[\d.]+)", block)
        return float(m.group(1)) if m else None

    return {
        "integratedLufs": grab("I", summary),
        "lraLu": grab("LRA", summary),
        "truePeakDbfs": grab("Peak", summary),
    }


def stft_mag(x: np.ndarray) -> np.ndarray:
    n = 1 + (len(x) - N_FFT) // HOP
    idx = np.arange(N_FFT)[None, :] + HOP * np.arange(n)[:, None]
    frames = x[idx] * np.hanning(N_FFT)[None, :]
    return np.abs(np.fft.rfft(frames, axis=1)).astype(np.float32)


def onset_envelope(mag: np.ndarray) -> np.ndarray:
    # 对数压缩谱通量（突出鼓/拨弦瞬态起音）
    logm = np.log1p(mag * 10.0)
    diff = np.maximum(0.0, logm[1:] - logm[:-1]).sum(axis=1)
    env = np.concatenate([[0.0], diff])
    # 去局部均值 + 归一化
    k = 16
    local = np.convolve(env, np.ones(k) / k, mode="same")
    env = np.maximum(0.0, env - local)
    env /= max(float(np.max(env)), 1e-9)
    return env


def acf(env: np.ndarray) -> np.ndarray:
    e = env - env.mean()
    n = 1 << int(np.ceil(np.log2(len(e) * 2)))
    f = np.fft.rfft(e, n)
    r = np.fft.irfft(f * np.conj(f), n)[: len(e)]
    return r / max(r[0], 1e-9)


def bpm_analysis(env: np.ndarray, fps: float) -> dict:
    r = acf(env)
    lags = np.arange(len(r))
    bpm_grid = np.arange(60.0, 200.01, 0.5)
    lag_grid = 60.0 / bpm_grid * fps
    # 自相关在整数 lag 上采样；同时按 1x/2x/4x 拍叠加，抑制倍频歧义
    def sample(lag: np.ndarray) -> np.ndarray:
        i0 = np.floor(lag).astype(int)
        frac = lag - i0
        ok = (i0 + 1) < len(r)
        out = np.zeros(len(lag))
        out[ok] = r[i0[ok]] * (1 - frac[ok]) + r[i0[ok] + 1] * frac[ok]
        return out

    score = np.zeros_like(bpm_grid)
    for mult in (1.0, 2.0, 4.0):
        score += sample(lag_grid * mult) / mult
    # 以 0.5–1.0 BPM 窗口平滑后取峰
    order = np.argsort(-score)
    peaks = []
    for i in order:
        bpm = float(bpm_grid[i])
        if all(abs(bpm - p[0]) > 2.0 for p in peaks):
            peaks.append((bpm, round(float(score[i]), 4), round(float(sample(lag_grid)[i]), 4)))
        if len(peaks) >= 6:
            break

    # 节拍清晰度：最佳 BPM 的原速自相关（0..1）与 1x/2x/4x 叠加分
    best = peaks[0]
    ac1 = best[2]
    # 节拍强度（onset 脉冲在最佳周期上的相位聚合度；0..1）
    period = 60.0 / best[0] * fps
    phases = np.exp(2j * np.pi * (np.arange(len(env)) % period) / period)
    pulse = float(np.abs(np.sum(env * phases)) / max(float(np.sum(env)), 1e-9))
    # 起始点密度（onset 峰值 / 秒）
    thr = max(0.12, float(np.mean(env) + 1.5 * np.std(env)))
    peak_idx = np.where((env[1:-1] > env[:-2]) & (env[1:-1] >= env[2:]) & (env[1:-1] > thr))[0] + 1
    density = len(peak_idx) / (len(env) / fps)
    # 峰值间隔一致性（归一化 IOI 的标准差，越小越稳）
    if len(peak_idx) > 4:
        ioi = np.diff(peak_idx) / fps
        ioi_med = float(np.median(ioi))
        ioi_cv = float(np.std(ioi) / max(ioi_med, 1e-9))
    else:
        ioi_med, ioi_cv = 0.0, 1.0
    return {
        "bpmBest": round(best[0], 1),
        "bpmTop": [[round(b[0], 1), round(b[1], 4), round(b[2], 4)] for b in peaks],
        "acfAtBestBeat": round(ac1, 4),
        "pulseClarity": round(pulse, 4),
        "onsetDensityPerSec": round(density, 2),
        "ioiMedianSec": round(ioi_med, 3),
        "ioiCv": round(ioi_cv, 3),
    }


def _bands_and_low(mag: np.ndarray, env: np.ndarray, fps: float) -> dict:
    freqs = np.fft.rfftfreq(N_FFT, 1 / SR)
    p = (mag ** 2).mean(axis=0)
    total = float(p.sum())

    def band(lo: float, hi: float) -> float:
        m = (freqs >= lo) & (freqs < hi)
        return float(p[m].sum()) / max(total, 1e-12) * 100.0

    bands = {
        "sub30_120": round(band(30, 120), 2),
        "low120_500": round(band(120, 500), 2),
        "mid500_2k": round(band(500, 2000), 2),
        "high2k_6k": round(band(2000, 6000), 2),
        "air6k_plus": round(band(6000, SR / 2), 2),
    }
    centroid = float((p * freqs).sum() / max(total, 1e-12))
    m = (freqs >= 30) & (freqs < 150)
    low = mag[:, m].sum(axis=1)
    low_rms = float(20 * np.log10(np.sqrt(np.mean(low ** 2)) + 1e-9))
    lenv = np.maximum(0.0, np.diff(low, prepend=low[0]))
    r = acf(lenv)
    bpm_grid = np.arange(60.0, 200.01, 0.5)
    lag_grid = 60.0 / bpm_grid * fps

    def sample(lag: np.ndarray) -> np.ndarray:
        i0 = np.floor(lag).astype(int)
        frac = lag - i0
        ok = (i0 + 1) < len(r)
        out = np.zeros(len(lag))
        out[ok] = r[i0[ok]] * (1 - frac[ok]) + r[i0[ok] + 1] * frac[ok]
        return out

    sc = sample(lag_grid) + sample(lag_grid * 2) / 2
    i = int(np.argmax(sc))
    period = max(60.0 / float(bpm_grid[i]) * fps, 1.0)
    pulse = float(np.abs(np.sum(lenv * np.exp(2j * np.pi * (np.arange(len(lenv)) % period) / period))) / max(float(lenv.sum()), 1e-9))
    return {
        "bandsPct": bands,
        "centroidHz": round(centroid, 1),
        "lowDrum": {
            "band30_150MeanDb": round(low_rms, 2),
            "band30_150Bpm": round(float(bpm_grid[i]), 1),
            "band30_150BpmStrength": round(float(sc[i]), 4),
            "band30_150PulseClarity": round(pulse, 4),
        },
    }


def analyze(path: Path) -> dict:
    x = decode(path)[:, 0]
    fps = SR / HOP
    mag = stft_mag(x)
    env = onset_envelope(mag)
    dur = len(x) / SR
    rms = float(np.sqrt(np.mean(x ** 2)))
    peak = float(np.max(np.abs(x)))
    # 能量时间曲线：2s 窗口 RMS(dBFS)
    win = int(SR * 2)
    nwin = len(x) // win
    seg = x[: nwin * win].reshape(nwin, win)
    curve = 20 * np.log10(np.sqrt((seg ** 2).mean(axis=1)) + 1e-9)
    # 首尾 1s 平均电平与引导/尾部静音
    edge = int(SR * 1.0)
    head_db = float(20 * np.log10(np.sqrt(np.mean(x[:edge] ** 2)) + 1e-9))
    tail_db = float(20 * np.log10(np.sqrt(np.mean(x[-edge:] ** 2)) + 1e-9))
    thresh = 10 ** (-50 / 20)
    nz = np.where(np.abs(x) > thresh)[0]
    lead = float(nz[0] / SR) if len(nz) else dur
    trail = float((len(x) - 1 - nz[-1]) / SR) if len(nz) else dur
    return {
        "path": str(path),
        "probe": ffprobe(path),
        "loudness": loudness(path),
        "rmsDbfs": round(20 * np.log10(rms + 1e-9), 2),
        "peakDbfs": round(20 * np.log10(peak + 1e-9), 2),
        "crestDb": round(20 * np.log10(peak / max(rms, 1e-9)), 2),
        "dynamic2sStdDb": round(float(np.std(curve)), 2),
        "dynamic2sRangeDb": round(float(np.max(curve) - np.min(curve)), 2),
        "energy2sCurveDbfs": [round(float(v), 1) for v in curve],
        "head1sDbfs": round(head_db, 2),
        "tail1sDbfs": round(tail_db, 2),
        "leadSilenceSec": round(lead, 3),
        "trailSilenceSec": round(trail, 3),
        "bpm": bpm_analysis(env, fps),
        **_bands_and_low(mag, env, fps),
    }


def main() -> None:
    args = [a for a in sys.argv[1:]]
    json_out = None
    plot_out = None
    paths = []
    i = 0
    while i < len(args):
        if args[i] == "--json":
            json_out = args[i + 1]
            i += 2
        elif args[i] == "--plot":
            plot_out = args[i + 1]
            i += 2
        else:
            paths.append(Path(args[i]))
            i += 1
    result = {}
    for p in paths:
        r = analyze(p)
        result[p.name] = r
        print(json.dumps({p.name: {k: v for k, v in r.items() if k != "energy2sCurveDbfs"}}, ensure_ascii=False, indent=2))
    if json_out:
        Path(json_out).write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n")
    if plot_out:
        plot_comparison(paths, result, Path(plot_out))


def plot_comparison(paths: list[Path], result: dict, out: Path) -> None:
    from PIL import Image, ImageDraw

    W, H = 1600, 220 * len(paths) + 120
    img = Image.new("RGB", (W, H), (18, 20, 28))
    d = ImageDraw.Draw(img)
    y0 = 20
    for p in paths:
        r = result[p.name]
        x = decode(p)[:, 0]
        w = W - 80
        bh = 110
        # 波形
        step = max(len(x) // w, 1)
        xx = x[: step * w].reshape(w, step)
        hi = xx.max(axis=1)
        lo = xx.min(axis=1)
        mid = y0 + bh // 2
        scale = (bh / 2) / max(float(np.max(np.abs(x))), 1e-6)
        for k in range(w):
            d.line([(40 + k, mid - hi[k] * scale), (40 + k, mid - lo[k] * scale)], fill=(110, 190, 255))
        d.text((40, y0 - 14), f"{p.name}  {r['probe']['durationSec']}s  {r['probe']['bitrateKbps']}kbps  {r['loudness']['integratedLufs']} LUFS  TP {r['loudness']['truePeakDbfs']} dB  BPM {r['bpm']['bpmBest']}  pulse {r['bpm']['pulseClarity']}  lowBpm {r['lowDrum']['band30_150Bpm']} ({r['lowDrum']['band30_150BpmStrength']})", fill=(240, 240, 250))
        y0 += bh
        # 能量曲线 2s windows
        curve = r["energy2sCurveDbfs"]
        if curve:
            cw = w / len(curve)
            cmax, cmin = max(curve), min(curve)
            eh = 70
            for k, v in enumerate(curve):
                t = (v - cmin) / max(cmax - cmin, 1e-6)
                bx = 40 + int(k * cw)
                by = y0 + eh - int(t * eh)
                d.rectangle([bx, by, bx + max(int(cw) - 1, 1), y0 + eh], fill=(255, 180, 80))
            d.text((44, y0), f"energy(2s RMS) {cmin:.1f}..{cmax:.1f} dBFS  bands {r['bandsPct']}", fill=(200, 200, 215))
        y0 += 100
    out.parent.mkdir(parents=True, exist_ok=True)
    img.save(out)


if __name__ == "__main__":
    main()
