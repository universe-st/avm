#!/usr/bin/env python3
"""慈宁宫石狮：从已校准的 64 张转圈候选生成地图图集；不调用生成服务。

python3 tools/make-cining-lion-turn.py --apply   # 本机素材大师项目 → 48 帧 WebP
python3 tools/make-cining-lion-turn.py --check   # 只读正式图集，不需要原视频
"""

import argparse
import json
from pathlib import Path

import numpy as np
from PIL import Image


ROOT = Path(__file__).resolve().parents[1]
PROJECT = Path.home() / '.dsh/game-material-master/projects/pmxudlj65873e1d'
SHEET = ROOT / 'public/assets/img/map/ch01/cining/lion-turn.webp'
SIZE, COLS, FOOT = 176, 8, 166
# 不能按时间等分。石台投影最窄的两处（23/52）是正背/正面，头部相对台心
# 偏移最大处（36/8）是右/左侧。跨首尾的 f00..02 与 f60..63 重叠，去掉重播段。
# 每行从一个校准的 45° 方位开始；四个正向在游戏里是帧 0/12/24/36。
PICKS = (
    23, 24, 25, 26, 28, 29,
    30, 31, 32, 33, 34, 35,
    36, 37, 38, 40, 41, 42,
    43, 45, 46, 48, 49, 50,
    52, 54, 55, 57, 59, 60,
    62, 63, 3, 4, 5, 7,
    8, 9, 10, 11, 13, 14,
    15, 16, 17, 19, 20, 22,
)


def key_lion(source: Path, axis: int) -> Image.Image:
    """原片的方石台随雕像一起转。取台面中轴抗漂移，只保留接触面以上的雕像。"""
    rgb = np.array(Image.open(source).convert('RGB'), dtype=np.int16)
    if rgb.shape != (768, 768, 3):
        raise ValueError(f'{source}: 需要 768² 的原始转圈候选')
    green = rgb[..., 1] - np.maximum(rgb[..., 0], rgb[..., 2])
    solid = green < 60
    alpha = np.clip((155 - green) / 125, 0, 1)
    # 足爪最外沿向下延伸，在约 6 个成品像素内收成圆弧，剔掉台角以及台壁。
    toes = np.flatnonzero(solid[548:566].any(axis=0))
    x = np.arange(768)
    radius = (toes[-1] - toes[0] + 1) / 2
    radial = abs(x - (toes[-1] + toes[0]) / 2) / radius
    end = 604 - 21 * radial ** 3
    alpha[566:] *= np.clip(end - np.arange(566, 768)[:, None], 0, 1)
    alpha[566:, radial > 1] = 0

    # 去溢色。将实心像素按距离向外传播，替换羽化区 RGB，避免压缩后绿边。
    rgb[..., 1] -= np.maximum(0, green - 2)
    filled = alpha > 0.99
    for _ in range(5):
        fringe = (alpha > 0) & ~filled
        if not fringe.any():
            break
        for dim, offset in ((0, -1), (0, 1), (1, -1), (1, 1)):
            edge = fringe & np.roll(filled, offset, axis=dim)
            y, x = np.where(edge)
            rgb[y, x] = rgb[y - (dim == 0) * offset, x - (dim == 1) * offset]
            filled[edge] = True
            fringe[edge] = False
    alpha[~filled] = 0
    rgba = Image.fromarray(np.dstack((rgb, np.rint(255 * alpha))).astype(np.uint8))
    # 所有帧同倍率、同台面。只平移轴心，不做逐帧尺寸归一，不把透视差补成缩放。
    body = rgba.crop((axis - 297, 44, axis + 297, 638))
    assert np.asarray(body.getchannel('A')).sum() == np.asarray(rgba.getchannel('A')).sum(), source
    # Lanczos 对半透明高反差边缘有负瓣，反预乘后限一次绿通道。
    out = np.array(body.resize((SIZE, SIZE), Image.Resampling.LANCZOS))
    neutral = (out[..., 0].astype(np.int16) + out[..., 2]) // 2
    out[..., 1] = np.minimum(out[..., 1], neutral + 3)
    return Image.fromarray(out)


def build(project: Path) -> None:
    atlas = Image.new('RGBA', (COLS * SIZE, len(PICKS) // COLS * SIZE))
    # 取八个校准方位的台壁中点，区间内插轴心。不能直接取每帧 bbox：正面附近
    # 原片台角从一侧跨到另一侧，单帧台心会跳 15 个源像素，头和足爪都跟着跳。
    axes = []
    for pick in PICKS[::6]:
        img = np.array(Image.open(project / 'turn/frames' / f'f{pick:02d}.png').convert('RGB'), dtype=np.int16)
        band = img[616:634]
        xs = np.flatnonzero((band[..., 1] - np.maximum(band[..., 0], band[..., 2]) < 60).all(axis=0))
        axes.append((int(xs[0]) + int(xs[-1]) + 1) / 2)
    for i, pick in enumerate(PICKS):
        axis = round(float(np.interp(i, range(0, 49, 6), [*axes, axes[0]])))
        frame = key_lion(project / 'turn/frames' / f'f{pick:02d}.png', axis)
        atlas.paste(frame, (i % COLS * SIZE, i // COLS * SIZE))
    atlas.save(SHEET, 'WEBP', quality=92, method=6)


def check() -> dict:
    atlas = Image.open(SHEET)
    assert atlas.format == 'WEBP' and atlas.mode == 'RGBA'
    assert atlas.size == (COLS * SIZE, len(PICKS) // COLS * SIZE)
    frames = np.asarray(atlas, dtype=np.int16).reshape((-1, SIZE, COLS, SIZE, 4))
    frames = frames.transpose(0, 2, 1, 3, 4).reshape((-1, SIZE, SIZE, 4))
    widths, tops, feet, heads = [], [], [], []
    for i, frame in enumerate(frames):
        core = frame[..., 3] > 128
        y, x = np.where(core)
        assert 1 < x.min() and x.max() < SIZE - 2 and y.min() > 1, f'clip: {i}'
        assert abs(int(y.max()) + 1 - FOOT) <= 1, f'foot drift: {i}'
        widths.append(int(np.ptp(x) + 1))
        tops.append(int(y.min()))
        feet.append(int(y.max()) + 1)
        heads.append(round(float(np.where(core[25:64])[1].mean() - SIZE / 2), 2))
    green = frames[..., 1] - np.maximum(frames[..., 0], frames[..., 2])
    spill = int(((green > 25) & (frames[..., 3] > 64)).sum())
    assert spill == 0, spill
    assert max(tops) - min(tops) <= 2
    assert abs(heads[0]) < 3 and abs(heads[24]) < 3
    assert heads[12] > 26 and heads[36] < -26
    assert min(heads[1:24]) > 0 and max(heads[25:]) < 0, '方向回摆'
    # 对透明区预乘后再比。既拦重复帧，也拦从最后一帧到第一帧的额外跳变。
    premul = frames.astype(np.float32)
    premul[..., :3] *= premul[..., 3:4] / 255
    diff = np.abs(np.roll(premul, -1, axis=0) - premul).mean(axis=(1, 2, 3))
    assert diff.min() > 0.5 and diff.max() < np.median(diff) * 2.4, diff
    return dict(picks=PICKS, bytes=SHEET.stat().st_size, size=atlas.size, frameSize=SIZE,
                feet=[min(feet), max(feet)], top=[min(tops), max(tops)], greenPixels=spill,
                widths=widths, headDX=heads, stepDiff=[round(float(d), 2) for d in diff])


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument('--apply', action='store_true')
    mode.add_argument('--check', action='store_true')
    parser.add_argument('--project', type=Path, default=PROJECT)
    args = parser.parse_args()
    if args.apply:
        build(args.project)
    print(json.dumps(check(), indent=2))
