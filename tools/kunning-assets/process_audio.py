#!/usr/bin/env python3
"""坤宁宫音频后期（纯本地、确定性 ffmpeg）：BGM 母带 + 4 条 SFX 裁静音/峰值校准。

BGM 2026-12-31 邮件 uid=294 重制：源换成战斗版候选 B（Suno job `amybk5u1tded51b`），
母带流程与旧版一致（裁头尾 → 10ms 淡入 / 1.5s 淡出 → loudnorm 两遍 → 128kbps CBR 48kHz 立体声）。
旧圆舞曲源保留在 `assets-src/audio/ch01_kunning_boss_source_v1_waltz{,_raw}.mp3/.m4a`，
重制证据与统计写到 `.evidence/email/294/`。

用法（工作目录 = 仓库根）：
  python3 tools/kunning-assets/process_audio.py bgm
  python3 tools/kunning-assets/process_audio.py sfx
  python3 tools/kunning-assets/process_audio.py stats
"""
from __future__ import annotations

import json
import math
import re
import subprocess
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
EV = ROOT / ".evidence/kunning-assets"
RAW_MUSIC = ROOT / ".evidence/email/294/candidates/songB.m4a"
BGM_SRC = ROOT / "assets-src/audio/ch01_kunning_boss_source.mp3"
BGM_SRC_RAW = ROOT / "assets-src/audio/ch01_kunning_boss_source_raw.m4a"
BGM_OUT = ROOT / "public/assets/audio/bgm/ch01_kunning_boss.mp3"
BGM_STATS = ROOT / ".evidence/email/294/audio-stats.json"
SFX_RAW = EV / "sfx-raw"
SFX_OUT = ROOT / "public/assets/audio/sfx"
STATS = EV / "audio-stats.json"

SFX_SPECS = {
    "kunning_water_chime": {"raw": "water_chime.mp3", "start": 0.14, "end": 1.45, "fadeIn": 0.008, "fadeOut": 0.25},
    "kunning_heart_form": {"raw": "heart_form.mp3", "start": 0.10, "end": 1.96, "fadeIn": 0.012, "fadeOut": 0.16},
    "kunning_barrier_shatter": {"raw": "barrier_shatter.mp3", "start": 0.09, "end": 1.30, "fadeIn": 0.006, "fadeOut": 0.10},
    "kunning_gate_open": {"raw": "gate_open.mp3", "start": 0.08, "end": 1.95, "fadeIn": 0.012, "fadeOut": 0.10},
}


def run(cmd: list[str], check: bool = True) -> subprocess.CompletedProcess:
    return subprocess.run(cmd, capture_output=True, text=True, check=check)


def decode(path: Path, sr: int = 44100, channels: int = 1) -> np.ndarray:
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
    fmt = d["format"]
    st = d["streams"][0]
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
    p = run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(path), "-filter_complex", "ebur128=peak=true", "-f", "null", "-"])
    txt = p.stderr
    def grab(label: str, block: str | None = None) -> float | None:
        src = txt if block is None else block
        m = re.search(rf"{label}:\s*(-?[\d.]+)", src)
        return float(m.group(1)) if m else None
    summary = txt[txt.rfind("Summary:"):] if "Summary:" in txt else txt
    return {
        "integratedLufs": grab("I", summary),
        "lraLu": grab("LRA", summary),
        "truePeakDbfs": grab("Peak", summary),
        "samplePeakDbfs": grab("Sample peak", txt),
    }


def simple_peak_rms(path: Path, sr: int = 48000) -> dict:
    p = run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(path), "-af", "volumedetect", "-f", "null", "-"])
    m_mean = re.search(r"mean_volume:\s*(-?[\d.]+)", p.stderr)
    m_max = re.search(r"max_volume:\s*(-?[\d.]+)", p.stderr)
    return {
        "meanVolumeDbfs": float(m_mean.group(1)) if m_mean else None,
        "maxVolumeDbfs": float(m_max.group(1)) if m_max else None,
    }


def trim_points(x: np.ndarray, sr: int, db_below_peak: float = 40.0, win_ms: float = 20.0) -> tuple[float, float]:
    w = int(sr * win_ms / 1000)
    n = len(x) // w
    r = np.sqrt(np.mean(x[: n * w].reshape(n, w) ** 2, axis=1) + 1e-18)
    db = 20 * np.log10(r)
    active = np.where(db > db.max() - db_below_peak)[0]
    start = max(0.0, active[0] * w / sr - 0.008)
    end = min(len(x) / sr, (active[-1] + 1) * w / sr + 0.06)
    return round(start, 3), round(end, 3)


def master_bgm() -> dict:
    BGM_SRC.parent.mkdir(parents=True, exist_ok=True)
    # 原始选中候选（Suno 实际返回 opus/m4a）留档 + 320k MP3 归档源
    BGM_SRC_RAW.write_bytes(RAW_MUSIC.read_bytes())
    run(["ffmpeg", "-y", "-v", "error", "-i", str(RAW_MUSIC), "-c:a", "libmp3lame", "-b:a", "320k", "-ar", "48000", "-ac", "2", str(BGM_SRC)])
    src = decode(RAW_MUSIC, sr=48000, channels=2)[:, 0]
    start, end = trim_points(src, 48000, db_below_peak=40.0, win_ms=20.0)
    dur = end - start
    fade_out = 1.5
    pre = f"atrim=start={start}:end={end},asetpts=PTS-STARTPTS,afade=t=in:st=0:d=0.01,afade=t=out:st={dur - fade_out:.3f}:d={fade_out}"
    # pass 1：在裁剪+淡化后的节目上测 loudnorm
    p1 = run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(RAW_MUSIC), "-af", pre + ",loudnorm=I=-16:TP=-1.0:LRA=7:print_format=json", "-f", "null", "-"])
    m = re.search(r"\{\s*\"input_i\".*?\}", p1.stderr, re.S)
    if not m:
        raise SystemExit("loudnorm 第一遍测量解析失败\n" + p1.stderr[-800:])
    meas = json.loads(m.group(0))
    lp = (
        f"loudnorm=I=-16:TP=-1.0:LRA=7:measured_I={meas['input_i']}:measured_TP={meas['input_tp']}"
        f":measured_LRA={meas['input_lra']}:measured_thresh={meas['input_thresh']}:offset={meas['target_offset']}:linear=true"
    )
    BGM_OUT.parent.mkdir(parents=True, exist_ok=True)
    run([
        "ffmpeg", "-y", "-v", "error", "-i", str(RAW_MUSIC), "-af", pre + "," + lp,
        "-ar", "48000", "-ac", "2", "-c:a", "libmp3lame", "-b:a", "128k", "-write_xing", "0", str(BGM_OUT),
    ])
    lo = loudness(BGM_OUT)
    # MP3 编码可能让真峰值略微过冲；若 TP > -1.0 则降低 0.25 dB 重出（最多 3 次）。
    tries = 0
    while lo["truePeakDbfs"] is not None and lo["truePeakDbfs"] > -1.0 and tries < 3:
        tries += 1
        target_i = -16.0 - 0.25 * tries
        lp2 = lp.replace("I=-16:", f"I={target_i}:").replace("TP=-1.0:", "TP=-1.4:")
        run([
            "ffmpeg", "-y", "-v", "error", "-i", str(RAW_MUSIC), "-af", pre + "," + lp2,
            "-ar", "48000", "-ac", "2", "-c:a", "libmp3lame", "-b:a", "128k", "-write_xing", "0", str(BGM_OUT),
        ])
        lo = loudness(BGM_OUT)
    info = {
        "version": "v2_battle",
        "musicJobId": "amybk5u1tded51b",
        "generationId": "gmybk5wij406239",
        "selectedSongId": "df334cab-d474-4dd1-8737-2ca64eee4c99",
        "previousVersionBackup": [
            "assets-src/audio/ch01_kunning_boss_source_v1_waltz.mp3",
            "assets-src/audio/ch01_kunning_boss_source_v1_waltz_raw.m4a",
        ],
        "selectedRaw": str(RAW_MUSIC.relative_to(ROOT)),
        "sourceMp3": str(BGM_SRC.relative_to(ROOT)),
        "sourceRawM4a": str(BGM_SRC_RAW.relative_to(ROOT)),
        "output": str(BGM_OUT.relative_to(ROOT)),
        "trim": {"startSec": start, "endSec": end, "programSec": round(dur, 3), "fadeInSec": 0.01, "fadeOutSec": fade_out},
        "loudnormPass1": meas,
        "loudnormRetries": tries,
        "outputProbe": ffprobe(BGM_OUT),
        "outputLoudness": lo,
        "outputPeakRms": simple_peak_rms(BGM_OUT),
        "sourceProbe": ffprobe(BGM_SRC),
    }
    print(json.dumps(info, ensure_ascii=False, indent=2))
    return info


def process_sfx() -> dict:
    SFX_OUT.mkdir(parents=True, exist_ok=True)
    results = {}
    for name, spec in SFX_SPECS.items():
        raw = SFX_RAW / spec["raw"]
        target_peak_lin = 10 ** (-4.0 / 20)
        x = decode(raw, sr=44100, channels=1)[:, 0]
        s = int(spec["start"] * 44100)
        e = int(spec["end"] * 44100)
        seg = x[s:e]
        peak = float(np.max(np.abs(seg)))
        gain_db = 20 * math.log10(target_peak_lin / max(peak, 1e-9))
        dur = spec["end"] - spec["start"]
        fo = min(spec["fadeOut"], dur - 0.05)
        fo_start = dur - fo
        af = (
            f"atrim=start={spec['start']}:end={spec['end']},asetpts=PTS-STARTPTS,"
            f"volume={gain_db:.2f}dB,afade=t=in:st=0:d={spec['fadeIn']},"
            f"afade=t=out:st={fo_start:.3f}:d={fo:.3f},alimiter=limit=0.85"
        )
        out = SFX_OUT / f"{name}.mp3"
        run([
            "ffmpeg", "-y", "-v", "error", "-i", str(raw), "-af", af,
            "-ac", "1", "-ar", "24000", "-c:a", "libmp3lame", "-b:a", "112k", "-write_xing", "0", str(out),
        ])
        results[name] = {
            "raw": str(raw.relative_to(ROOT)),
            "rawSource": f"~/.dsh/game-material-master/sfx-jobs/{ {'kunning_water_chime':'fmy8q9yfof4dffa','kunning_heart_form':'fmy8q9yfz6de3b3','kunning_barrier_shatter':'fmy8q9yg85f6d6c','kunning_gate_open':'fmy8q9ygef78460'}[name] }/takes/{spec['raw']}",
            "output": str(out.relative_to(ROOT)),
            "trim": {"startSec": spec["start"], "endSec": spec["end"], "fadeInSec": spec["fadeIn"], "fadeOutSec": fo},
            "gainDb": round(gain_db, 2),
            "probe": ffprobe(out),
            "peakRms": simple_peak_rms(out),
            "loudness": loudness(out),
        }
        print(name, json.dumps(results[name], ensure_ascii=False))
    return results


def update_stats(bgm: dict | None = None, sfx: dict | None = None, stats_path: Path = STATS) -> dict:
    cur = json.loads(stats_path.read_text()) if stats_path.exists() else {}
    if bgm is not None:
        cur["bgm"] = bgm
    if sfx is not None:
        cur["sfx"] = sfx
    stats_path.parent.mkdir(parents=True, exist_ok=True)
    stats_path.write_text(json.dumps(cur, ensure_ascii=False, indent=2) + "\n")
    return cur


def main() -> None:
    cmd = sys.argv[1] if len(sys.argv) > 1 else "stats"
    if cmd == "bgm":
        update_stats(bgm=master_bgm(), stats_path=BGM_STATS)
    elif cmd == "sfx":
        update_stats(sfx=process_sfx())
    else:
        print(STATS.read_text() if STATS.exists() else "{}")


if __name__ == "__main__":
    main()
