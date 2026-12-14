"""Static detail passes in source pixels. All light is baked below the game's fog."""
from math import cos, pi, sin
from random import Random

from PIL import Image, ImageDraw, ImageFilter, ImageOps


def pool(image, x, y, rx, ry, color, strength):
    # Soft falloff, clipped by paste, without resizing the pixel art itself.
    ramp = ImageOps.invert(Image.radial_gradient('L')).point(lambda v: strength * (v / 255) ** 2)
    image.paste(color, (x-rx, y-ry, x+rx, y+ry), ramp.resize((rx*2, ry*2)))


def floor_details(floor, tile):
    t = tile
    rng = Random(93)
    layer = Image.new('RGBA', floor.size)
    d = ImageDraw.Draw(layer)
    # Vermilion silk, paired key borders and a small lozenge weave under the gate.
    left, right, top, end = 14*t+7, 17*t-7, 4*t, 13*t
    d.rectangle((left, top, right, end), (137, 29, 21, 138))
    for y in range(top+7, end-6, 14):
        for x in range(left+23, right-14, 14):
            d.line([(x-7,y),(x,y-7),(x+7,y),(x,y+7),(x-7,y)], (206,96,43,55))
    for x, dx in [(left,1),(right,-1)]:
        for offset in (2,12):
            d.line((x+dx*offset, top, x+dx*offset, end), (246,171,80,146), 2)
        for y in range(top+1,end-11,12):
            d.line([(x+dx*i,y+j) for i,j in [(5,0),(5,8),(9,8),(9,4),(7,4)]], (251,188,88,135))
    for x in range(left,right,3):
        d.line((x,end,x,end+rng.randrange(4,10)), (222,148,68,133), 2)
    # Worn octagonal brass inlay. Flat, much quieter than the gold interaction ring.
    cx, cy = 16*t, 20*t
    for radius in (112,107,92):
        points = [(cx+round(radius*cos(i*pi/4+pi/8)),cy+round(radius*sin(i*pi/4+pi/8))) for i in range(8)]
        d.line(points+[points[0]], (202,149,70,105), 2)
    for i in range(8):
        a = i*pi/4
        petals = [(cx+round(u*cos(a)-v*sin(a)),cy+round(u*sin(a)+v*cos(a)))
                  for u,v in [(13,0),(42,-15),(61,-12),(81,0),(61,12),(42,15),(13,0)]]
        d.polygon(petals, (37,113,106,85), (227,176,99,124))
        d.line((petals[0],petals[3]), (210,172,107,92), 2)
    # Lattice window light on the firewood room floor, with scattered chaff.
    for x in [4*t,24*t]:
        for i in range(5):
            for j in range(4):
                u,v = x+i*32+j*13,54*t+j*30
                d.polygon([(u,v),(u+27,v),(u+38,v+25),(u+11,v+25)], (114,180,199,42))
    for c,r,n in [(5,45,250),(6,54,95),(10,58,70),(20,55,70)]:
        for _ in range(n):
            x,y = int(rng.gauss(c*t+24,55)),int(rng.gauss(r*t+24,44))
            d.line((x,y,x+rng.randrange(-10,11),y+rng.randrange(-7,8)), (214,157,71,rng.randrange(42,143)))
    floor.alpha_composite(layer)
    pool(floor, 6*t,54*t,275,250,(86,151,180,255),97)
    pool(floor,16*t,19*t,510,330,(214,155,73,255),67)
    pool(floor,15*t,4*t,245,280,(254,120,40,255),105)
    pool(floor,5*t,46*t,228,159,(248,171,69,255),74)


def wall_details(layer, rows, tile):
    """Stagger masonry and bevel only exposed edges so continuous walls read as runs."""
    d = ImageDraw.Draw(layer)
    for r,row in enumerate(rows):
        for c,ch in enumerate(row):
            if ch != '#':
                continue
            x,y = c*tile,r*tile
            for i in range(3):
                u,v = x+((r+i)%2)*tile//2,y+i*tile//3
                d.line((u,v,u,v+15),(17,33,35,255))
                d.line((u+1,v,u+1,v+15),(61,87,83,255))
                d.line((x,v,x+tile-1,v),(20,35,37,255))
            for dx,dy in [(0,1),(1,0),(-1,0),(0,-1)]:
                if not (0 <= r+dy < len(rows) and 0 <= c+dx < len(row)) or rows[r+dy][c+dx]=='#':
                    continue
                for k,color in enumerate([(22,21,22),(122,85,51),(206,164,92),(62,52,46),(44,65,66)]):
                    u = x+(tile-1 if dx>0 else 0)-dx*k
                    v = y+(tile-1 if dy>0 else 0)-dy*k
                    d.line((u,v,u+abs(dy)*(tile-1),v+abs(dx)*(tile-1)),color+(255,))


def contact(image, alpha, x, y, radius):
    pad = radius*4
    mask = ImageOps.expand(alpha, pad).filter(ImageFilter.GaussianBlur(radius)).point(lambda v: v*.72)
    image.paste((12,10,17,255),(x-pad+2,y-pad+radius//2),mask)
