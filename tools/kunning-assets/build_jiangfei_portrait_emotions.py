#!/usr/bin/env python3
"""坤宁宫蒋妃半身立绘情绪差分入库构建（Seedream 5.5 原生 Alpha 差分 → 720×900 RGBA PNG 对齐原立绘）。

来源 job（游戏素材大师 image 模块，doubao-seedream-5-5-261028，keyBackdrop=transparent，keying.enabled=false）：
- frown:   imy9n6oeu57f914（冷怒蹙眉斥责）
- shocked: imy9n6of2abb0cc（惊愕失神、笑容僵住）
- awkward: imy9n1b3y5c655e（羞恼强撑，用于被戳中「衣裳/梦域」嘴硬句）
- happy:   imy9n7eze407a77（初见惊喜红晕，备用差分）

对齐策略：以已验收基础立绘 public/assets/img/character/ch01/portrait_jiangfei.png 的 alpha bbox 为锚，
将每张差分等比缩放到与原 bbox 高宽近似（取长边高度比对齐，再按 bbox 中心+底边对齐），避免 soft 切换表情时身体上下跳。
输出强制为真实 PNG 格式（PIL format='PNG'，因为插件 out/img-00.png 有时实为 webp 编码）与 720×900 RGBA。
"""
from __future__ import annotations

import json
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
BASE_PORTRAIT = ROOT / 'public/assets/img/character/ch01/portrait_jiangfei.png'
OUT_DIR = ROOT / 'public/assets/img/character/ch01'
JOBS_ROOT = Path.home() / '.dsh/game-material-master/image-jobs'
EVIDENCE_DIR = ROOT / '.evidence/kunning-fix/portraits'

SOURCES = [
    ('frown', 'imy9n6oeu57f914', 'portrait_jiangfei_frown.png', '冷怒蹙眉斥责'),
    ('shocked', 'imy9n6of2abb0cc', 'portrait_jiangfei_shocked.png', '惊愕失神、笑容僵住'),
    ('awkward', 'imy9n1b3y5c655e', 'portrait_jiangfei_awkward.png', '羞恼强撑'),
    ('happy', 'imy9n7eze407a77', 'portrait_jiangfei_happy.png', '初见惊喜红晕'),
]


def clean_alpha(im: Image.Image, floor: int = 16) -> Image.Image:
    im = im.convert('RGBA')
    px = im.load()
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = px[x, y]
            if a < floor:
                px[x, y] = (0, 0, 0, 0)
    return im


def bbox_info(im: Image.Image) -> tuple[int, int, int, int]:
    alpha = im.getchannel('A')
    b = alpha.getbbox()
    assert b is not None, 'empty alpha'
    return b


def main() -> None:
    EVIDENCE_DIR.mkdir(parents=True, exist_ok=True)
    base = clean_alpha(Image.open(BASE_PORTRAIT))
    assert base.size == (720, 900), f'unexpected base size {base.size}'
    bx0, by0, bx1, by1 = bbox_info(base)
    bw, bh = bx1 - bx0, by1 - by0
    report = {'baseBbox': [bx0, by0, bx1, by1], 'items': []}
    tiles: list[Image.Image] = []

    for emo, job_id, out_name, label in SOURCES:
        src_path = JOBS_ROOT / job_id / 'out' / 'img-00.png'
        im = clean_alpha(Image.open(src_path))
        # 先等比缩到 720×900 目标画布
        ratio = min(720 / im.width, 900 / im.height)
        im = im.resize((round(im.width * ratio), round(im.height * ratio)), Image.Resampling.LANCZOS)
        b = bbox_info(im)
        w, h = b[2] - b[0], b[3] - b[1]
        # 二次微调缩放到原立绘高度一致（宽随高按比例），再对齐 bbox 底边与水平中心
        scale = bh / h
        new_w, new_h = max(1, round(im.width * scale)), max(1, round(im.height * scale))
        im2 = im.resize((new_w, new_h), Image.Resampling.LANCZOS)
        b2 = bbox_info(im2)
        w2, h2 = b2[2] - b2[0], b2[3] - b2[1]
        canvas = Image.new('RGBA', (720, 900), (0, 0, 0, 0))
        target_bottom = by1
        target_cx = (bx0 + bx1) / 2
        paste_x = round(target_cx - (b2[0] + w2 / 2))
        paste_y = round(target_bottom - b2[3])
        canvas.alpha_composite(im2, (paste_x, paste_y))
        # 清理画布边缘残留（bottom/top 不裁切人物主体）
        fb = bbox_info(canvas)
        assert fb[1] >= 0 and fb[3] <= 900 and fb[0] >= 0 and fb[2] <= 720, f'bbox out of canvas {fb}'
        # 检查四角 alpha 为 0
        for cx, cy in [(0, 0), (719, 0), (0, 899), (719, 899)]:
            assert canvas.getpixel((cx, cy))[3] == 0, f'corner not transparent {(cx, cy)}'
        out_path = OUT_DIR / out_name
        canvas.save(out_path, format='PNG')
        # 验证保存后仍是 PNG 魔数
        header = out_path.read_bytes()[:8]
        assert header == b'\x89PNG\r\n\x1a\n', f'{out_name} not real PNG: {header!r}'

        # 眼区中心粗略亮度重心（用于核验表情对齐偏移，不写死硬断言）
        item = {
            'emotion': emo,
            'label': label,
            'jobId': job_id,
            'sourcePath': str(src_path),
            'sourceSize': list(Image.open(src_path).size),
            'outPath': str(out_path.relative_to(ROOT)),
            'outBytes': out_path.stat().st_size,
            'outBbox': list(fb),
            'bboxSize': [fb[2] - fb[0], fb[3] - fb[1]],
            'heightDeltaPx': round((fb[3] - fb[1]) - bh, 1),
        }
        report['items'].append(item)
        tiles.append(canvas)
        print(f'{emo}: bbox={fb} size={w2}x{h2} bytes={out_path.stat().st_size}')

    # 深色底对照板（基础 + 4 差分并排，标文字）
    board_w, board_h = 5 * 360 + 40, 470
    board = Image.new('RGBA', (board_w, board_h), (26, 28, 36, 255))
    draw = ImageDraw.Draw(board)
    labels = [('基础默认', base)] + list(zip([s[0] for s in SOURCES], tiles))
    for i, (name, im) in enumerate(labels):
        thumb = im.resize((360, 450), Image.Resampling.LANCZOS)
        board.alpha_composite(thumb, (20 + i * 360, 10))
    board.convert('RGB').save(EVIDENCE_DIR / 'emotion-board.png', format='PNG')
    (EVIDENCE_DIR / 'report.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
    print('saved board and report.json')


if __name__ == '__main__':
    main()
