"""Build the 12 D08 dream fragments from the game's own art. Requires Pillow."""
from pathlib import Path
from random import Random
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageOps

ROOT = Path(__file__).resolve().parents[1]
IMG = ROOT / 'public/assets/img'
CAST = IMG / 'character/ch01'
K = CAST / 'kitchen'
RAW = ROOT / 'assets-src/map/ch01/kitchen-map/raw'
OUT = IMG / 'ui/ch01/kitchen'
SIZE = (720, 360)
MAP = Image.open(IMG / 'map/ch01/kitchen.webp')
Z = CAST / 'portrait_zhou_shocked.png'
KEN = K / 'portrait_laoken.png'
MAI = K / 'portrait_laomai.png'
CRACK = [(418, -5), (353, 95), (376, 101), (332, 198), (357, 187), (286, 365)]


def sprite(name, direction='down'):
    if name == 'zhou':
        return CAST / f'zhou_{direction}.png'
    return K / name / f'{name}_{direction}.png'


def place(canvas, path, x, y, height, mirror=False):
    pic = Image.open(path).convert('RGBA')
    pic = pic.crop(pic.getbbox())
    pic = pic.resize((round(pic.width * height / pic.height), height), Image.Resampling.LANCZOS)
    if mirror:
        pic = ImageOps.mirror(pic)
    at = x - pic.width // 2, y
    shadow = Image.new('RGBA', pic.size, '#08051d')
    shadow.putalpha(pic.getchannel('A'))
    canvas.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(7)), (at[0]+5, y+5))
    canvas.alpha_composite(pic, at)


def background(col, row):
    x, y = col * 48, row * 48
    tile = MAP.crop((x-192, y-96, x+192, y+96)).resize(SIZE).filter(ImageFilter.GaussianBlur(3))
    return Image.blend(tile.convert('RGBA'), Image.new('RGBA', SIZE, '#0b132c'), .56)


def flare(canvas, points, color, width):
    layer = Image.new('RGBA', SIZE)
    d = ImageDraw.Draw(layer)
    d.line(points, color, width * 4)
    canvas.alpha_composite(layer.filter(ImageFilter.GaussianBlur(width * 4)))
    d.line(points, '#fff5dc', width)
    canvas.alpha_composite(layer)


def fracture(canvas, points, tint):
    # Faceted rim, reflected slivers of the actual scene and a few bright dust motes.
    rand = Random(812)
    overlay = Image.new('RGBA', SIZE)
    d = ImageDraw.Draw(overlay)
    for i in range(58):
        x, y = rand.randint(10, 710), rand.randint(10, 350)
        if 130 < x < 590 and 55 < y < 280:
            continue
        w = rand.randint(6, 39)
        h = rand.randint(7, 42)
        if x > 360:
            w = -w
        tri = [(x, y), (x+w, y-h), (x+w//2, y+h//3)]
        if i % 3 == 0:
            mask = Image.new('L', SIZE)
            ImageDraw.Draw(mask).polygon(tri, 180)
            canvas.paste(ImageChops.offset(canvas, w*2, h), mask=mask)
        d.polygon(tri, (95, 201, 246, rand.randint(20, 90)))
        d.line(tri[:2], (193, 240, 255, 190), 2)
    for i in range(95):
        x, y = rand.randrange(720), rand.randrange(360)
        if abs(x-360) < 110 or abs(x-360) > 240:
            d.rectangle((x, y, x+2, y+2), (255, 209, 127, rand.randint(70, 240)))
    canvas.alpha_composite(overlay)
    flare(canvas, points, tint, 2)
    for p, side in [(points[1], -1), (points[3], 1)]:
        x, y = p
        flare(canvas, [p, (x+side*29, y-12), (x+side*26, y-19), (x+side*60, y-36)], tint, 1)


def panel(name, left, right, points=CRACK, tint='#58caff'):
    mask = Image.new('L', SIZE)
    ImageDraw.Draw(mask).polygon([(0, 0), *points, (0, 360)], 255)
    scene = Image.composite(left, right, mask)
    fracture(scene, points, tint)
    edge = Image.new('L', SIZE)
    ImageDraw.Draw(edge).rounded_rectangle((24, 16, 696, 344), 50, 255)
    scene.putalpha(edge.filter(ImageFilter.GaussianBlur(15)).point(lambda v: max(0, int((v-36)*255/219))))
    scene.save(OUT / f'fail_{name}.webp', quality=84, method=6)


def portrait(path, x=495, height=510, y=20, mirror=False):
    canvas = background(16, 6)
    place(canvas, path, x, y, height, mirror)
    return canvas


if __name__ == '__main__':
    OUT.mkdir(exist_ok=True, parents=True)
    gate = background(15, 4)
    place(gate, RAW/'gate.png', 191, 24, 249)
    flare(gate, [(70, 252), (316, 252)], '#ff3030', 6)
    flare(gate, [(147, 257), (285, 354)], '#fa2828', 5)
    panel('gate', gate, portrait(Z), tint='#ff4c46')

    lane = background(15, 20)
    place(lane, sprite('old_ken'), 193, 26, 170)
    place(lane, sprite('zhou'), 209, 150, 200)
    panel('ahead', lane, portrait(KEN))
    for name, prop in [('cabinet', 'cabinet'), ('hay', 'haystack')]:
        room = background(5 if name == 'hay' else 27, 45)
        place(room, RAW/f'{prop}.png', 196, 39, 278)
        if name == 'hay':
            place(room, sprite('old_ken', 'left'), 288, 92, 229)
        panel(name, room, portrait(KEN if name == 'cabinet' else Z), tint='#ffb74b')

    # The disguise runs out on Zhou's face. The missed reply still has Ken's face.
    panel('disguise', portrait(KEN, 355, 625, 0), portrait(Z, 355, 625, 0))
    silence = portrait(KEN, 204, 441)
    place(silence, OUT/'reply.png', 277, 242, 87)
    panel('missed', silence, portrait(MAI, 500, 493, 26, True), tint='#ffad54')
    for name, actor, face in [('oldken', 'old_ken', KEN), ('oldmai', 'old_mai', MAI),
                              ('cook', 'cook', None), ('helper', 'cook', None),
                              ('eunuch', 'eunuch', None), ('guard', 'guard', None)]:
        kitchen = name in ('cook', 'helper')
        room = background(11, 40) if kitchen else background(15, 13)
        if kitchen:
            place(room, RAW/('stove.png' if name == 'cook' else 'basket.png'), 180, 67, 198)
        else:
            place(room, sprite('zhou', 'up'), 180, 129, 245)
        side = name in ('helper', 'oldmai', 'guard')
        if face:
            watcher = portrait(face, 519, 545, 24, side)
        else:
            watcher = portrait(sprite(actor, 'down_left' if side else 'down'), 505, 735, 21)
        if side:
            panel(name, ImageOps.mirror(watcher), ImageOps.mirror(room), [(720-x, y) for x, y in CRACK])
        else:
            panel(name, room, watcher)
