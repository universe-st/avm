"""读取发布用 WebP，按 alpha > 60 量鞋底、侧向双步、接缝与头部皮肤重心。"""
import json
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1] / 'public/assets/img/character/ch01/q'


def measure(path):
    image = Image.open(path).convert('RGBA')
    cells = np.split(np.array(image), 20, axis=1)
    widths = []
    heights = []
    margins = []
    soles = []
    faces = []
    offsets = []
    thumbs = []
    for cell in cells:
        mask = cell[:, :, 3] > 60
        y, x = np.where(mask)
        heights.append(int(np.ptp(y)) + 1)
        soles.append(int(y.max()) + 1)
        margins.append(int(min(x.min(), mask.shape[1] - x.max() - 1)))
        widths.append(int(np.ptp(np.where(mask[350:])[1])))
        red, green, blue, alpha = cell[:170].astype(int).transpose(2, 0, 1)
        skin = (alpha > 120) & (red > 155) & (red > green + 10) & (green > blue + 6)
        faces.append(int(skin.sum()))
        offsets.append(float(np.where(skin)[1].mean() - np.where(alpha > 120)[1].mean()))
        # 预乘 alpha，透明区 RGB 不参与帧差。
        thumbs.append(np.asarray(Image.fromarray(cell).convert('RGBa').resize((60, 120)), float))
    delta = np.abs(np.diff(thumbs + thumbs[:1], axis=0)).mean((1, 2, 3))
    return dict(size=image.size, height=[min(heights), max(heights)], margin=min(margins),
                soles=sorted(set(soles)), shoeSpan=widths, seam=round(float(delta[-1] / delta[:-1].mean()), 3),
                face=int(np.median(faces)), offset=round(float(np.median(offsets)), 2))


if __name__ == '__main__':
    print(json.dumps({p.stem.removeprefix('zhou_q_walk_'): measure(p)
                      for p in sorted(ROOT.glob('zhou_q_walk_*.webp'))}, indent=2))
