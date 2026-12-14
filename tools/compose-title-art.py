"""D01 静态标题画面。参数坐标均基于 1440×2560 原稿。"""
from PIL import Image, ImageFilter
import numpy as np
from pathlib import Path


def compose(source):
    assert source.size == (1440, 2560)
    # 在小白周围加强蓝色轮廓，保留帽兜的白色高光。
    rgb = np.array(source.convert('RGB'), dtype=np.float32)
    y, x = np.ogrid[:2560, :1440]
    light = np.exp(-((x-836)/96)**2 - ((y-1608)/106)**2)
    rgb[:, :, 0] *= 1 - light * .55
    rgb[:, :, 1] += (255 - rgb[:, :, 1]) * light * .52
    rgb[:, :, 2] += (255 - rgb[:, :, 2]) * light
    # 等比留出下方菜单区。将画面边缘的墨色渐隐延伸到设备裁切区。
    plate = Image.fromarray(rgb.astype('uint8')).resize((828, 1472), Image.Resampling.LANCZOS)
    frame = np.pad(np.array(plate), ((76, 372), (126, 126), (0, 0)), mode='reflect')
    y, x = np.ogrid[:1920, :1080]
    blur = np.array(Image.fromarray(frame).filter(ImageFilter.GaussianBlur(18)))
    edge = np.clip((abs(x-540)-374)/40, 0, 1)[:, :, None]
    frame = frame*(1-edge) + blur*edge
    mask = np.minimum(np.clip((540-abs(x-540))/185, 0, 1), np.clip((1550-y)/245, 0, 1))
    mix = (mask*mask*(3-2*mask))[:, :, None]
    return Image.fromarray((frame*mix + np.array([5, 6, 10])*(1-mix)).astype('uint8'))


if __name__ == '__main__':
    root = Path(__file__).resolve().parents[1]
    with Image.open(root/'assets-src/title/title_bg_v2.png') as image:
        compose(image).save(root/'public/assets/img/title/title_dream.webp', quality=94, method=6)
