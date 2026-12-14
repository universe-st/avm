"""D02 从 D01 运行图切出近景、小白和两张加色光罩。坐标均为运行图像素。"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter
import numpy as np

folder = Path(__file__).resolve().parents[1] / 'public/assets/img/title'
art = Image.open(folder / 'title_dream.webp').convert('RGB')
atlas = Image.new('RGBA', (480, 432))


def contour(points, blur):
    mask = Image.new('L', art.size)
    ImageDraw.Draw(mask).polygon(points, fill=255)
    return mask.filter(ImageFilter.GaussianBlur(blur))


# 小白左缘沿周全发梢、肩线走，留天蓝光，避开头发与衣领。
spirit = contour([(572, 964), (580, 940), (627, 936), (646, 951), (650, 1008),
                  (630, 1033), (616, 1058), (602, 1067), (592, 1065), (581, 1023),
                  (565, 1017), (559, 1012), (564, 995), (573, 979)], 1.5)
cut = art.copy()
cut.putalpha(spirit)
atlas.paste(cut.crop((548, 928, 660, 1072)), (252, 220))

# 缝合被小白遮住的极窄背景。横向取右侧同高度的台阶，保留环境蓝光。
clean = art.copy()
fill = art.crop((648, 928, 700, 1072)).transpose(Image.Transpose.FLIP_LEFT_RIGHT)
fill = fill.resize((112, 144)).filter(ImageFilter.GaussianBlur(6))
clean.paste(fill, (548, 928), spirit.crop((548, 928, 660, 1072)).filter(ImageFilter.MaxFilter(3)))
# 周全连同脚底投影一起前移。羽化带在轮廓外，足够覆盖原位置与两侧位移。
near = contour([(483, 916), (565, 912), (660, 926), (666, 1060), (609, 1092),
                (609, 1182), (597, 1285), (477, 1285), (477, 1190), (454, 1152),
                (454, 1016), (482, 987)], 7)
clean.putalpha(near)
atlas.paste(clean.crop((440, 890, 680, 1306)), (4, 4))

# 低分辨率发光层只选裂缝的冷白高光，滤掉金色屋顶和人物。
y, x = np.ogrid[:832, :896]
white = np.array(art.crop((92, 310, 988, 1142)), float).min(axis=2)
mask = np.clip((white-157)/90, 0, 1) * np.clip((y-105)/110, 0, 1)
mask *= np.clip((y-440 + abs(x-448)*1.25)/60, 0, 1) * np.clip((768-y)/160, 0, 1)
core = Image.fromarray((mask*255).astype('uint8')).resize((224, 208))
light = Image.new('RGBA', core.size, (160, 208, 255))
light.putalpha(Image.blend(core.filter(ImageFilter.GaussianBlur(2)),
                           core.filter(ImageFilter.GaussianBlur(7)), .55))
atlas.paste(light, (252, 4))

# 矿工眼灯的红晕和细亮芯同相。
y, x = np.ogrid[-32:32, -64:64]
halo = np.exp(-(x/28)**2 - (y/13)**2)
beam = np.exp(-(x/25)**2 - (y/3)**2)
eye = np.stack([halo+beam, halo*.19+beam*.66, halo*.09+beam*.42], axis=2)
atlas.paste(Image.fromarray((np.minimum(1, eye)*255).astype('uint8')), (252, 368))
atlas.save(folder / 'title_layers.webp', quality=94, method=6)
