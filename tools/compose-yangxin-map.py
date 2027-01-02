#!/usr/bin/env python3
"""确定性拼装养心殿地形，复用宫苑石板与墙瓦画法，立物取正式贴图。"""
from pathlib import Path
import importlib.util
import json,re,sys
from PIL import Image,ImageDraw
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'tools'))
spec=importlib.util.spec_from_file_location('palace',ROOT/'tools/compose-kunning-map.py');K=importlib.util.module_from_spec(spec);spec.loader.exec_module(K)
K.COLS,K.ROWS=40,56
S=48
PACK=ROOT/'src/maps/ch01-yangxin'
OUT=ROOT/'public/assets/img/map/ch01/yangxin'
E=ROOT/'.evidence/docs/screenshots/yangxin-map';E.mkdir(parents=True,exist_ok=True)
rows=re.findall(r"  '([#.oP~=]{40})'",(PACK/'room.ts').read_text());assert len(rows)==56 and all(len(row)==40 for row in rows)
im=Image.new('RGBA',(40*S,56*S),(25,37,43,255))
for r in range(56):
 for c in range(40):
  ch=rows[r][c]
  tile=K.marble_tile(c,r) if r<23 else K.kunning_gallery_tile(c,r) if c<14 or c>25 else K.road_tile(c,r)
  if ch=='#':tile=K.kunning_gallery_tile(c,r)
  if 18<=c<=22 and r>=23:tile=K.red_carpet_tile(c,r)
  im.alpha_composite(tile,(c*S,r*S))
walls={(c,r) for r in range(56) for c in range(40) if rows[r][c]=='#'}
# Draw only the boundary of solid building masses. Interior roof rows are distinct from courtyard walls.
edge={p for p in walls if any((p[0]+dx,p[1]+dy) not in walls and 0<=p[0]+dx<40 and 0<=p[1]+dy<56 for dx,dy in [(1,0),(-1,0),(0,1),(0,-1)])}
K.draw_courtyard_walls(im,edge,edge,set())
for box in [(0,0,7,18),(32,0,39,18),(0,46,13,55),(26,46,39,55)]:K.draw_slate_roof_block(im,box,seed_off=box[0]+box[1])
# Outdoor tree and flower foundations are visible on exactly the blocked base cells.
d=ImageDraw.Draw(im)
scene=json.loads((PACK/'scenery.json').read_text())
covered={(a[1],a[2]) for a in scene['props']}|{(c,r) for c in range(5,8) for r in range(28,30)}|{(c,r) for c in range(34,37) for r in range(26,28)}
assert all((c,r) in covered for r in range(56) for c in range(40) if rows[r][c]=='o')
for name,c,r,w,h in scene['props']:
 if name in ['tree-bloom','peony']:
  x,y=c*S,r*S;d.rounded_rectangle((x+2,y+2,x+S-2,y+S-2),5,fill=(192,183,160),outline=(69,66,58),width=2);d.rectangle((x+7,y+7,x+S-7,y+S-7),fill=(81,85,59))
# North hall and relief are architectural blockers, baked into terrain.
def stamp(name,left,top,width):
 sp=Image.open(OUT/f'{name}.webp').convert('RGBA');sp=sp.resize((width,round(sp.height*width/sp.width)),Image.Resampling.LANCZOS);im.alpha_composite(sp,(left,top))
stamp('hall',8*S,6*S-round(24*S*698/1400),24*S)
stamp('relief',17*S,33*S,6*S)
# The hall already contains its own steps. Keep the walkable courtyard free of
# guide lines so the baked terrain and collision grid remain visually aligned.
for i in range(8):
 c=i%2*20;r=i//2*14;target=OUT/f'terrain-{i}.webp'; temp=target.with_suffix('.tmp.webp'); im.crop((c*S,r*S,(c+20)*S,(r+14)*S)).convert('RGB').save(temp,quality=93,method=6); temp.replace(target)
preview=im.copy()
for a in sorted(scene['standees'],key=lambda a:a['y']):
 if a['key'].startswith('img.map.ch01.yangxin'):path=OUT/(a['name']+'.webp')
 else:path=ROOT/'public/assets/img/map/ch01'/scene['sources'][a['name']][1]
 sp=Image.open(path).convert('RGBA').resize((round(a['w']/2),round(a['h']/2)),Image.Resampling.LANCZOS)
 preview.alpha_composite(sp,(round(a['x']/2-sp.width/2),round(a['y']/2-sp.height)))
preview.save(E/'full.png')
preview.crop((8*S,0,32*S,23*S)).save(E/'courtyard.png')
preview.crop((8*S,0,32*S,23*S)).resize((96,96),Image.Resampling.LANCZOS).convert('RGB').save(ROOT/'public/assets/img/core/save_yangxin.webp',quality=90)
print('8 terrain blocks and 2 references ready',E)
