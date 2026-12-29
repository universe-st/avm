#!/usr/bin/env python3
"""坤宁宫素材预览板：给邮件/复核用（preview-portrait 由之前脚本生成，这里补齐其余）。"""
from __future__ import annotations

import importlib.util
import json
import math
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
EV = ROOT / ".evidence/kunning-assets"
JF = ROOT / "public/assets/img/character/kunning/jiangfei"
DIRS = ["down", "down_left", "down_right", "left", "right", "up", "up_left", "up_right"]
DIR_LABEL = {
    "down": "down 正南 front", "down_left": "down_left 西南 3/4", "down_right": "down_right 东南 3/4",
    "left": "left 西", "right": "right 东 (镜像 left)", "up": "up 正北 back",
    "up_left": "up_left 西北 3/4背", "up_right": "up_right 东北 3/4背 (镜像 up_left)",
}


def load_mpg():
    spec = importlib.util.spec_from_file_location("kunning_prev_mpg", ROOT / "tools/make-miner-patrol-guard.py")
    mod = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = mod
    spec.loader.exec_module(mod)
    return mod


mpg = load_mpg()
kit = mpg.kit


def font(size: int):
    try:
        return kit.font(size)
    except Exception:
        return None


def text(draw, xy, s, size=13, fill=(235, 236, 240)):
    f = font(size)
    if f is not None:
        draw.text(xy, s, font=f, fill=fill)
    else:
        draw.text(xy, s, fill=fill)


def decode(path: Path, sr: int = 24000, channels: int = 1) -> np.ndarray:
    raw = subprocess.check_output(["ffmpeg", "-v", "error", "-i", str(path), "-ac", str(channels), "-ar", str(sr), "-f", "f32le", "-"])
    return np.frombuffer(raw, dtype=np.float32).reshape(-1, channels)


def draw_waveform(draw, x, y, w, h, samples, color=(120, 200, 255), rms_color=(255, 196, 96)):
    n = len(samples)
    if n == 0:
        return
    seg = np.array_split(samples, w)
    mids = []
    for i, s in enumerate(seg):
        if len(s) == 0:
            continue
        lo, hi = float(s.min()), float(s.max())
        draw.line((x + i, y + (1 - (hi + 1) / 2) * h, x + i, y + (1 - (lo + 1) / 2) * h), fill=color)
        mids.append(float(np.sqrt(np.mean(s * s))))
    # RMS 包络
    if mids:
        step = max(1, len(mids) // 400)
        pts = [(x + i, y + (1 - (min(1.0, mids[i]) * 1.6 + 1) / 2) * h) for i in range(0, len(mids), step)]
        if len(pts) > 1:
            draw.line(pts, fill=rms_color, width=1)


def build_walk_contact() -> None:
    tw, th = 84, 150
    left = 130
    rows = len(DIRS)
    board = Image.new("RGB", (left + 18 * tw + 16, 46 + rows * (th + 20)), (20, 22, 30))
    d = ImageDraw.Draw(board)
    text(d, (10, 10), "Jiangfei walk sheets · 18 frames × 224×400 · WebP q92 · total width 4032 ≤ 4096 · each cell 1:1 aspect thumbnail", 13, (225, 228, 238))
    for r, name in enumerate(DIRS):
        p = JF / f"walk_{name}.webp"
        sheet = Image.open(p).convert("RGBA")
        y0 = 46 + r * (th + 20)
        text(d, (8, y0 + 4), name, 12, (240, 220, 150))
        text(d, (8, y0 + 22), f"{p.stat().st_size // 1024} KB", 10, (170, 178, 196))
        text(d, (8, y0 + 38), "mirror" if name in ("right", "up_right") else "real AI", 10, (150, 210, 170) if name not in ("right", "up_right") else (240, 170, 130))
        for i in range(18):
            cell = sheet.crop((i * 224, 0, (i + 1) * 224, 400)).resize((tw - 4, th), Image.Resampling.LANCZOS)
            bg = Image.new("RGBA", cell.size, (38, 42, 58, 255))
            bg.alpha_composite(cell)
            x = left + i * tw
            board.paste(bg.convert("RGB"), (x, y0))
            d.rectangle((x, y0, x + tw - 5, y0 + th - 1), outline=(62, 68, 90))
    board.save(EV / "walk-contact.png", optimize=True)


def build_sprites_preview() -> None:
    W = 1400
    # 顶部：8 向静态 160×200
    top_h = 250
    board = Image.new("RGB", (W, top_h + 48 + 8 * 250 + 24), (20, 22, 30))
    d = ImageDraw.Draw(board)
    text(d, (12, 10), "Jiangfei 8-dir static (320×400, figure h=371, bottom=394) + walk previews (18f × 224×400)", 15, (230, 232, 242))
    sx = 36
    for i, name in enumerate(DIRS):
        im = Image.open(JF / f"jiangfei_{name}.png").convert("RGBA")
        # 深色底 + 脚底参考线
        tile = Image.new("RGBA", (320, 400), (34, 38, 54, 255))
        tile.alpha_composite(im)
        td = ImageDraw.Draw(tile)
        td.line((0, 394, 319, 394), fill=(86, 220, 140, 110))
        td.line((160, 20, 160, 394), fill=(86, 150, 240, 90))
        tile = tile.resize((160, 200), Image.Resampling.LANCZOS)
        x = 20 + i * 172
        y = 40
        board.paste(tile.convert("RGB"), (x, y))
        d.rectangle((x, y, x + 159, y + 199), outline=(78, 86, 112))
        text(d, (x, y - 18), name + (" [mirror]" if name == "up_right" else ""), 11, (240, 214, 140))
    text(d, (12, top_h + 4), "Walk cycle · 8 sampled frames of 18 per direction (full 18f see walk-contact.png / each walk_*.webp)", 14, (225, 228, 238))
    y = top_h + 34
    tw, th = 132, 222
    for name in DIRS:
        sheet = Image.open(JF / f"walk_{name}.webp").convert("RGBA")
        text(d, (10, y + 6), DIR_LABEL[name], 11, (240, 220, 150) if name not in ("right", "up_right") else (244, 176, 130))
        text(d, (10, y + 26), "AI real walk" if name not in ("right", "up_right") else "mirror", 10, (150, 210, 170) if name not in ("right", "up_right") else (244, 176, 130))
        for k, idx in enumerate([0, 2, 5, 7, 10, 12, 15, 17]):
            cell = sheet.crop((idx * 224, 0, (idx + 1) * 224, 400)).resize((tw, th), Image.Resampling.LANCZOS)
            bg = Image.new("RGBA", cell.size, (34, 38, 54, 255))
            bg.alpha_composite(cell)
            x = 140 + k * (tw + 12)
            board.paste(bg.convert("RGB"), (x, y))
            d.rectangle((x, y, x + tw - 1, y + th - 1), outline=(64, 70, 94))
        y += th + 12
    board.save(EV / "preview-jiangfei-sprites.png", optimize=True)


def build_fx_sfx_preview() -> None:
    W = 1400
    attack = json.loads((EV / "attack-report.json").read_text()) if (EV / "attack-report.json").exists() else None
    stats = json.loads((EV / "audio-stats.json").read_text()) if (EV / "audio-stats.json").exists() else None
    sfx_names = ["kunning_water_chime", "kunning_heart_form", "kunning_barrier_shatter", "kunning_gate_open"]
    sfx_cn = {"kunning_water_chime": "泉水叮咚 water_chime", "kunning_heart_form": "水心成形 heart_form", "kunning_barrier_shatter": "心防碎散 barrier_shatter", "kunning_gate_open": "宫门缓开 gate_open"}
    rows = 2
    tw, th = 150, 176
    attack_h = 40 + rows * (th + 46)
    sfx_h = 44 + len(sfx_names) * 112 + 20
    board = Image.new("RGB", (W, attack_h + sfx_h + 20), (20, 22, 30))
    d = ImageDraw.Draw(board)
    text(d, (12, 10), "Jiangfei attack strips · 12f × 340×400 · WebP q92 · frameMs=55 · ★ hitFrame · blue line = originX · green = bottom 394", 14, (230, 232, 242))
    if attack:
        for r, rep in enumerate(attack["strips"]):
            y0 = 38 + r * (th + 46)
            m = rep["measured"]
            text(d, (14, y0), f"{rep['name']} / {rep['label']} · first h={m['firstFrameHeight']} bottom={m['firstFrameBottom']} · {rep['placement']['scaleLimit']} · originX={rep['originX']} · hitFrame={rep['hitFrame']}", 12, (240, 220, 150))
            sheet = Image.open(ROOT / rep["file"]).convert("RGBA")
            picks = [0, 1, 2, 3, 4, 6, 8, 11] if rep["name"] == "attack_fengxiu" else [0, 1, 2, 3, 4, 5, 8, 11]
            for k, idx in enumerate(picks):
                cell = sheet.crop((idx * 340, 0, (idx + 1) * 340, 400)).resize((tw, th), Image.Resampling.LANCZOS)
                bg = Image.new("RGBA", cell.size, (36, 40, 54, 255))
                bg.alpha_composite(cell)
                x = 14 + k * (tw + 6)
                y = y0 + 22
                board.paste(bg.convert("RGB"), (x, y))
                d.rectangle((x, y, x + tw - 1, y + th - 1), outline=(90, 96, 124) if idx != rep["hitFrame"] else (255, 214, 90))
                text(d, (x + 4, y + 3), f"f{idx:02d}" + (" ★" if idx == rep["hitFrame"] else ""), 10, (255, 230, 130) if idx == rep["hitFrame"] else (200, 206, 224))
            text(d, (14 + 8 * (tw + 6) + 8, y0 + 30), "f00..f11 完整 12 帧见", 10, (170, 178, 196))
            text(d, (14 + 8 * (tw + 6) + 8, y0 + 48), "attack-contact.png", 10, (170, 178, 196))
    text(d, (12, attack_h), "SFX (real Seed-Audio takes → mono 24kHz 112kbps MP3, peak ≈ −4 dBFS, trimmed/faded)", 14, (230, 232, 242))
    for i, name in enumerate(sfx_names):
        p = ROOT / "public/assets/audio/sfx" / f"{name}.mp3"
        y0 = attack_h + 30 + i * 112
        info = stats["sfx"][name] if stats and name in stats.get("sfx", {}) else {}
        x = decode(p, sr=24000)[:, 0]
        wave_box = (230, y0 + 8, 920, 78)
        d.rectangle((wave_box[0], wave_box[1], wave_box[0] + wave_box[2], wave_box[1] + wave_box[3]), fill=(16, 18, 26), outline=(60, 66, 86))
        draw_waveform(d, wave_box[0], wave_box[1], wave_box[2], wave_box[3], x, color=(130, 205, 255), rms_color=(255, 196, 96))
        probe = info.get("probe", {})
        peak = info.get("peakRms", {})
        loud = info.get("loudness", {})
        text(d, (12, y0 + 6), f"{name}", 13, (240, 220, 150))
        text(d, (12, y0 + 26), sfx_cn[name], 11, (210, 214, 228))
        text(d, (12, y0 + 46), f"{probe.get('durationSec','?')}s · {probe.get('sampleRate','?')}Hz mono · {probe.get('bitrateKbps','?')}kbps · {info.get('probe',{}).get('bytes','?')} B", 10, (170, 178, 196))
        text(d, (12, y0 + 64), f"peak {peak.get('maxVolumeDbfs','?')} dBFS · mean {peak.get('meanVolumeDbfs','?')} dB · I {loud.get('integratedLufs','?')} LUFS", 10, (170, 178, 196))
        text(d, (12, y0 + 82), f"trim {info.get('trim',{}).get('startSec','?')}–{info.get('trim',{}).get('endSec','?')}s · gain {info.get('gainDb','?')} dB", 10, (150, 160, 180))
    board.save(EV / "preview-fx-sfx.png", optimize=True)


def build_bgm_preview() -> None:
    stats = json.loads((EV / "audio-stats.json").read_text())
    b = stats["bgm"]
    p = ROOT / "public/assets/audio/bgm/ch01_kunning_boss.mp3"
    x = decode(p, sr=12000, channels=1)[:, 0]
    W, H = 1400, 560
    board = Image.new("RGB", (W, H), (20, 22, 30))
    d = ImageDraw.Draw(board)
    probe = b["outputProbe"]
    loud = b["outputLoudness"]
    pk = b["outputPeakRms"]
    text(d, (14, 12), "《小皇帝的心事》— ch01_kunning_boss.mp3 · Suno chirp-v6 (song B: song-087b6ef0…) ·《小皇帝的早朝》爱情喜剧变调", 15, (236, 232, 210))
    text(d, (14, 38), f"duration {probe['durationSec']}s · {probe['bitrateKbps']}kbps CBR · {probe['sampleRate']}Hz · {probe['channels']}ch · {probe['bytes']} B · integrated {loud['integratedLufs']} LUFS · TP {loud['truePeakDbfs']} dBFS · LRA {loud['lraLu']} LU", 12, (170, 214, 180))
    text(d, (14, 60), f"trim {b['trim']['startSec']}–{b['trim']['endSec']}s · fadeIn 10ms / fadeOut 1.5s · mean {pk.get('meanVolumeDbfs')} dB · max {pk.get('maxVolumeDbfs')} dB · est. tempo ≈103–104 BPM (autocorr beat 0.58s)", 12, (170, 190, 214))
    wx, wy, ww, wh = 20, 92, W - 40, 250
    d.rectangle((wx, wy, wx + ww, wy + wh), fill=(14, 16, 24), outline=(64, 70, 92))
    draw_waveform(d, wx, wy, ww, wh, x, color=(124, 196, 255), rms_color=(255, 196, 96))
    for frac in (0.25, 0.5, 0.75):
        xx = wx + int(ww * frac)
        d.line((xx, wy, xx, wy + wh), fill=(52, 58, 80))
        text(d, (xx - 16, wy + wh + 4), f"{probe['durationSec'] * frac:.0f}s", 10, (150, 158, 178))
    text(d, (wx, wy + wh + 4), "0s", 10, (150, 158, 178))
    text(d, (wx + ww - 40, wy + wh + 4), f"{probe['durationSec']:.0f}s", 10, (150, 158, 178))
    # 首尾放大：淡入/淡出
    head = x[: 12000 * 3]
    tail = x[-12000 * 3 :]
    for i, (label, seg) in enumerate((("head 0–3s (10ms fade-in)", head), ("tail last 3s (1.5s fade-out)", tail))):
        bx = 20 + i * (ww // 2 + 10)
        by, bw, bh = 400, ww // 2 - 20, 100
        d.rectangle((bx, by, bx + bw, by + bh), fill=(14, 16, 24), outline=(64, 70, 92))
        draw_waveform(d, bx, by, bw, bh, seg, color=(180, 160, 255), rms_color=(255, 196, 96))
        text(d, (bx + 4, by - 18), label, 11, (226, 220, 190))
    text(d, (20, 524), "Selection: candidates A (114.0s, LRA 2.3, centroid 562Hz, 104.8 BPM) vs B (114.8s, LRA 4.0, centroid 618Hz, 103.4 BPM); B chosen for closer target BPM + mid-forward timbre.", 11, (170, 178, 196))
    board.save(EV / "preview-bgm.png", optimize=True)


def build_stage_edict_preview() -> None:
    W, H = 1400, 760
    board = Image.new("RGB", (W, H), (20, 22, 30))
    d = ImageDraw.Draw(board)
    text(d, (12, 10), "Kunning Court battle stage (720×1280 WebP q92, safe 560×560 @ 80,600) · edict_clue (640×800 PNG) · head_jiangfei (128×128) · portrait (720×900)", 13, (232, 232, 242))
    stage = Image.open(ROOT / "public/assets/img/battle/ch01/kunning_court.webp").convert("RGB").resize((366, 650), Image.Resampling.LANCZOS)
    board.paste(stage, (16, 44))
    sd = ImageDraw.Draw(board)
    sx, sy, sw, sh = 80 / 720 * 366, 600 / 1280 * 650, 560 / 720 * 366, 560 / 1280 * 650
    sd.rectangle((16 + sx, 44 + sy, 16 + sx + sw, 44 + sy + sh), outline=(255, 224, 120), width=2)
    edict = Image.open(ROOT / "public/assets/img/kunning/edict_clue.png").convert("RGB").resize((336, 420), Image.Resampling.LANCZOS)
    board.paste(edict, (402, 44))
    head = Image.open(ROOT / "public/assets/img/character/battle/heads/head_jiangfei.png").convert("RGBA")
    hb = Image.new("RGBA", (128, 128), (36, 40, 54, 255)); hb.alpha_composite(head)
    board.paste(hb.convert("RGB").resize((128, 128), Image.Resampling.LANCZOS), (402, 486))
    text(d, (402, 622), "head_jiangfei.png 128×128 RGBA", 11, (170, 178, 196))
    portrait = Image.open(ROOT / "public/assets/img/character/ch01/portrait_jiangfei.png").convert("RGBA")
    pb = Image.new("RGBA", portrait.size, (34, 38, 54, 255)); pb.alpha_composite(portrait)
    board.paste(pb.convert("RGB").resize((216, 270), Image.Resampling.LANCZOS), (756, 44))
    text(d, (756, 320), "portrait_jiangfei.png 720×900 RGBA", 11, (170, 178, 196))
    # 右侧文字读数
    text(d, (990, 60), "kunning_court.webp", 14, (240, 220, 150))
    text(d, (990, 84), "720×1280 WebP q92 · 182,512 B", 11, (200, 206, 224))
    text(d, (990, 104), "safe zone x80..640, y600..1160", 11, (200, 206, 224))
    text(d, (990, 140), "edict_clue.png", 14, (240, 220, 150))
    text(d, (990, 164), "640×800 RGB PNG · 646,257 B", 11, (200, 206, 224))
    text(d, (990, 184), "upper pseudo-text blurred (r=11, feather 42)", 11, (200, 206, 224))
    text(d, (990, 204), "cinnabar heart + blue splash arcs untouched", 11, (200, 206, 224))
    text(d, (990, 240), "head_jiangfei.png", 14, (240, 220, 150))
    text(d, (990, 264), "128×128 RGBA · circle cut · 6px margin", 11, (200, 206, 224))
    board.save(EV / "preview-stage-edict.png", optimize=True)


def main() -> None:
    build_walk_contact()
    build_sprites_preview()
    build_fx_sfx_preview()
    build_bgm_preview()
    build_stage_edict_preview()
    print("previews ok")


if __name__ == "__main__":
    main()
