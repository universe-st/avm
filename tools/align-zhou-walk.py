"""D04 重排周全双步循环。用已有 sprite 视频，北向保留已校正镜头推拉的版本。"""
import argparse
import io
import runpy
import subprocess
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image

TOOLS = Path(__file__).resolve().parent
q = runpy.run_path(str(TOOLS / 'make-ch01-q-walk20.py'))
nearest = runpy.run_path(str(TOOLS / 'repair-kitchen-walk-assets.py'))['nearest_solid_color']
# 按完整双步、鞋子开合、成品接缝筛选。左向原窗口只有一次明显跨步，取右向逐帧镜像。
WINDOWS = {'front': (65, 29), 'right': (19, 29), 'downLeft': (84, 24), 'upLeft': (91, 28)}
MIRROR = {'right': 'left', 'down_left': 'down_right', 'up_left': 'up_right'}
W, H, COUNT = 168, q['FRAME_H'], q['FRAME_COUNT']


def prepare(frames):
    boxes = [q['content_bbox'](f) for f in frames]
    # 鞋底先平移到同一水平线。取并集等比缩放，宽方向预留 1px，绝不逐帧调大小。
    left = min(b[0] for b in boxes)
    right = max(b[2] for b in boxes)
    height = max(b[3] - b[1] for b in boxes)
    scale = min((W - 2) / (right - left), 371 / height)
    w, h = round((right - left) * scale), round(height * scale)
    cells = []
    for frame, (_, _, _, bottom) in zip(frames, boxes):
        crop = Image.fromarray(frame).crop((left, bottom - height, right, bottom))
        cell = Image.new('RGBA', (W, H))
        cell.paste(crop.resize((w, h), Image.Resampling.LANCZOS), ((W - w) // 2, 394 - h))
        rgba = np.array(cell)
        alpha = rgba[:, :, 3]
        color, dist = nearest(rgba, alpha >= 245)
        edge = (alpha > 0) & (alpha < 245) & (dist <= 6)
        rgba[edge, :3] = color[edge]
        cell = Image.fromarray(rgba)
        aligned = Image.new('RGBA', (W, H))
        aligned.paste(cell, (0, 394 - q['content_bbox'](rgba)[3]))
        cells.append(aligned)
    return cells


def save(out, name, cells):
    # 前进中的并脚相位最接近站定。循环只做轮换，不倒放、不拼接半步。
    first = {'left': 7, 'right': 7, 'down_left': 4, 'down_right': 4,
             'up_left': 6, 'up_right': 6}.get(name, 0)
    cells = cells[first:] + cells[:first]
    sheet = Image.new('RGBA', (W * COUNT, H))
    for index, cell in enumerate(cells):
        sheet.paste(cell, (index * W, 0))
    sheet.save(out / f'zhou_q_walk_{name}.webp', quality=92, method=6)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--out', type=Path, required=True)
    parser.add_argument('--project', type=Path, default=q['DEFAULT_PROJECT'])
    args = parser.parse_args()
    args.out.mkdir(exist_ok=True, parents=True)
    # 旧北向已按趋势校正过 28% 的推拉，锁定干净基线，避免反复压缩。
    base = subprocess.check_output(['git', 'show', '0ac866a:public/assets/img/character/ch01/q/zhou_q_walk_up.webp'], cwd=TOOLS)
    back = np.array(Image.open(io.BytesIO(base)).convert('RGBA'))
    save(args.out, 'up', prepare(np.split(back, COUNT, axis=1)))
    for source, (start, period) in WINDOWS.items():
        with tempfile.TemporaryDirectory() as tmp:
            paths = q['extract_video_frames'](args.project / 'videos' / f'{source}.mp4', Path(tmp))
            frames = [q['key_out'](q['load_rgb'](paths[start + round(i * period / COUNT)])) for i in range(COUNT)]
            cells = prepare(frames)
            name = q['DIRECTIONS'][source]
            save(args.out, name, cells)
            if name in MIRROR:
                save(args.out, MIRROR[name], [c.transpose(Image.Transpose.FLIP_LEFT_RIGHT) for c in cells])


if __name__ == '__main__':
    main()
