#!/usr/bin/env python3
"""Build elite Chu art from authorised source jobs, preserving whole-frame scale.

Run build to export PNG directions, head and four WebP sheets. Run check for
alpha edges, frame dimensions and device texture limits. Raw evidence stays out
of the asset tree. No generation service is invoked here.
"""
from pathlib import Path
import argparse
import json
import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageOps

ROOT = Path(__file__).resolve().parents[1]
GMM = Path.home() / '.dsh/game-material-master'
OUT = ROOT / '.evidence/docs/screenshots/yangxin-art/staging/assets/img/character/battle'
PUBLIC = ROOT / '.evidence/docs/screenshots/yangxin-art/staging'
EVIDENCE = ROOT / '.evidence/docs/screenshots/yangxin-art'
DATA = ROOT / '.evidence/docs/screenshots/yangxin-art/staging/elite-chu-manifest.json'
PROJECT = 'pmye49z6gdfcc3e'
JOBS = {
    'counter': ('smye4i2qw628ef7', [0, 23, 29, 34, 37, 42, 80, 96], True),
    'lunge': ('smye4i2r0edcd43', [0, 20, 24, 27, 29, 32, 85, 96], False),
    'cleave': ('smye4i2r6bfea99', [0, 17, 20, 25, 34, 42, 75, 96], False),
    'finisher': ('smye4i2rc4ac1e4', [0, 7, 16, 35, 46, 50, 75, 96], False),
}


def key(rgb):
    """Green excess matte with one-pixel cleanup and complete despill."""
    v = np.asarray(rgb.convert('RGB')).astype(np.float32)
    excess = v[:, :, 1] - np.maximum(v[:, :, 0], v[:, :, 2])
    alpha = np.clip((90-excess)/65, 0, 1)
    alpha[:3] = alpha[-3:] = 0
    alpha[:, :3] = alpha[:, -3:] = 0
    v[:, :, 1] -= np.maximum(excess, 0)
    v = np.dstack([v, alpha*255]).clip(0, 255).astype(np.uint8)
    return clean(Image.fromarray(v))


def clean(im):
    a = np.asarray(im).copy()
    # Isolated compression fragments cannot become part of the figure bbox.
    n, labels, stats, _ = cv2.connectedComponentsWithStats((a[:, :, 3] > 45).astype('uint8'))
    if n > 1:
        keep = np.where(stats[:, cv2.CC_STAT_AREA] >= max(16, stats[1:, cv2.CC_STAT_AREA].max()*.0008))[0]
        keep = keep[keep != 0]
        a[:, :, 3] *= np.isin(labels, keep)
    a[a[:, :, 3] < 12, 3] = 0
    return Image.fromarray(a)


def gray_key(rgb, debug_name):
    """GrabCut a constant charcoal studio background without erasing metal."""
    v=np.asarray(rgb.convert('RGB'))
    index=int(debug_name.rsplit('-',1)[1])
    polygons={
      16:[(207,158),(219,143),(304,118),(322,121),(338,144),(342,175),(338,202),(352,217),(357,240),(351,277),(336,307),(329,325),(322,335),(328,387),(328,422),(303,430),(261,427),(252,414),(263,395),(251,382),(263,332),(263,320),(254,308),(253,292),(268,267),(249,235),(243,213),(210,204),(203,181)],
      35:[(286,120),(324,130),(392,165),(405,183),(405,212),(389,239),(390,261),(370,287),(350,309),(344,326),(329,330),(326,356),(330,386),(327,426),(304,431),(264,425),(252,416),(267,396),(249,379),(263,332),(265,320),(254,307),(251,288),(266,263),(267,248),(272,237),(271,216),(276,193),(274,172),(279,148)],
      46:[(203,192),(244,188),(252,211),(274,215),(297,234),(309,265),(312,284),(316,315),(312,340),(306,351),(308,367),(324,394),(328,426),(301,430),(261,425),(251,413),(263,396),(271,386),(250,374),(239,343),(221,333),(220,380),(204,411),(183,424),(161,408),(122,350),(114,318),(124,296),(146,278),(173,275),(196,294),(213,309),(206,282),(205,263),(211,246)],
      50:[(170,768),(212,753),(222,771),(239,773),(260,785),(281,807),(287,839),(299,854),(306,879),(304,900),(308,928),(326,947),(328,969),(305,974),(264,972),(249,959),(263,944),(266,936),(241,918),(226,903),(213,908),(209,945),(189,974),(166,977),(146,957),(125,925),(111,896),(114,869),(131,845),(153,834),(174,831),(194,845),(195,823),(182,805)],
      75:[(727,761),(766,750),(780,768),(800,768),(824,779),(839,800),(850,827),(847,848),(854,864),(864,883),(862,912),(850,929),(865,943),(871,967),(845,974),(808,972),(795,961),(808,948),(813,937),(791,928),(776,908),(762,899),(751,915),(750,949),(733,973),(716,976),(695,960),(670,913),(667,880),(681,854),(703,837),(728,835),(744,845),(742,823),(735,800)],
      96:[(1365,706),(1405,709),(1401,730),(1420,741),(1433,763),(1437,795),(1427,813),(1427,831),(1434,854),(1429,876),(1419,890),(1420,911),(1416,940),(1416,960),(1394,965),(1356,958),(1349,946),(1358,929),(1349,920),(1351,902),(1333,900),(1335,934),(1328,956),(1312,959),(1290,941),(1272,907),(1262,871),(1269,845),(1282,821),(1305,809),(1326,815),(1341,833),(1348,829),(1342,808),(1344,784),(1357,763),(1364,744)]
    }
    # Coordinates were traced at half resolution on a three-column contact sheet.
    poly=np.array(polygons[index],dtype=np.int32)
    offsets={16:(0,0),35:(544,0),46:(1088,0),50:(0,544),75:(544,544),96:(1088,544)}
    ox,oy=offsets[index]
    if index in [35,46]:
        # These two were traced in their local contact cells.
        pass
    elif index in [50,75,96]:poly-=np.array([ox,oy])
    poly*=2
    region=np.zeros(v.shape[:2],np.uint8);cv2.fillPoly(region,[poly],255)
    outer=cv2.dilate(region,np.ones((17,17),np.uint8))
    inner=cv2.erode(region,np.ones((13,13),np.uint8))
    mask=np.where(outer>0,cv2.GC_PR_BGD,cv2.GC_BGD).astype('uint8')
    mask[region>0]=cv2.GC_PR_FGD
    span=v.max(axis=2).astype(int)-v.min(axis=2)
    gray=(span<25)&(v.max(axis=2)>65)
    mask[(outer>0)&gray]=cv2.GC_PR_BGD
    mask[(inner>0)&~gray]=cv2.GC_FGD
    cv2.grabCut(v,mask,None,np.zeros((1,65)),np.zeros((1,65)),5,cv2.GC_INIT_WITH_MASK)
    alpha=np.isin(mask,[cv2.GC_FGD,cv2.GC_PR_FGD]).astype('uint8')*255
    rgba=clean(Image.fromarray(np.dstack([v,alpha])))
    rgba.save(EVIDENCE/f'{debug_name}.png')
    return rgba


def bbox(im):
    a=np.asarray(im)[:, :, 3]
    y,x=np.where(a>60)
    return int(x.min()),int(y.min()),int(x.max()+1),int(y.max()+1)


def clean_output(im):
    a=np.asarray(im).copy()
    a[:,:,1]=np.minimum(a[:,:,1],np.maximum(a[:,:,0],a[:,:,2]))
    a[a[:,:,3]<4]=0
    return Image.fromarray(a)


def box_h(b):
    return b[3]-b[1]


def static_art():
    paths=GMM/'projects'/PROJECT/'images'
    dirs={'down':'front','down_left':'downLeft','left':'left','up_left':'upLeft','up':'back'}
    imgs={k:key(Image.open(paths/f'{v}.png')) for k,v in dirs.items()}
    # Exact mirrors preserve the symmetric robot's head and body volume.
    for dest,src in [('down_right','down_left'),('right','left'),('up_right','up_left')]:
        imgs[dest]=ImageOps.mirror(imgs[src])
    ratios=[(bbox(im)[2]-bbox(im)[0])/box_h(bbox(im)) for im in imgs.values()]
    width=int(np.ceil((max(ratios)*371+12)/8)*8)
    out=OUT/'elite-chu';out.mkdir(exist_ok=True,parents=True);(OUT/'heads').mkdir(exist_ok=True)
    rendered={}
    meta={}
    for name,im in imgs.items():
        b=bbox(im); crop=im.crop(b);factor=371/crop.height
        crop=crop.resize((round(crop.width*factor),371),Image.Resampling.LANCZOS)
        frame=Image.new('RGBA',(width,400));frame.alpha_composite(crop,((width-crop.width)//2,23))
        p=out/f'elite_chu_{name}.png';frame=clean_output(frame);frame.save(p)
        rendered[name]=frame
        meta[name]={'file':str(p.relative_to(PUBLIC)), 'bbox':list(bbox(frame))}
    head=imgs['down'].crop((270,100,510,360))
    head.thumbnail((128,128),Image.Resampling.LANCZOS)
    canvas=Image.new('RGBA',(128,128));canvas.alpha_composite(head,((128-head.width)//2,(128-head.height)//2))
    canvas=clean_output(canvas);canvas.save(OUT/'heads/elite_chu.png')
    board=Image.new('RGB',(width*4,800),'#282d38')
    for i,(name,im) in enumerate(rendered.items()):
        board.paste(im,(i%4*width,i//4*400),im)
        ImageDraw.Draw(board).text((i%4*width+8,i//4*400+4),name,fill='white')
    board.save(EVIDENCE/'standing-eight-directions.jpg',quality=95)
    return {'frameWidth':width,'frameHeight':400,'figureHeight':371,'origin':[.5,.985],'dirs':meta}


def skills():
    result={}
    evidence=[]
    for skill,(job,picks,mirror) in JOBS.items():
        cap=cv2.VideoCapture(str(GMM/'sequence-jobs'/job/'videos/output.mp4'))
        allframes=[]
        while True:
            ok,a=cap.read()
            if not ok:break
            allframes.append(Image.fromarray(a[:,:,::-1]))
        imgs=[]
        for j,index in enumerate(picks):
            im=allframes[index]
            corners=np.asarray(im)[[0,-1]][:,[0,-1]]
            if corners[:,:,1].mean()-corners[:,:,[0,2]].mean()>60:
                im=key(im)
            else:
                im=gray_key(im,f'{skill}-mask-{index}')
            if mirror:im=ImageOps.mirror(im)
            imgs.append(im)
        boxes=[bbox(im) for im in imgs]
        union=(min(b[0] for b in boxes),min(b[1] for b in boxes),max(b[2] for b in boxes),max(b[3] for b in boxes))
        initial=boxes[0]
        scale=min(371/box_h(initial),494/(union[2]-union[0]),388/box_h(union))
        w,h=round((union[2]-union[0])*scale),round(box_h(union)*scale)
        x=(500-w)//2;y=394-h
        frames=[]
        for im in imgs:
            f=Image.new('RGBA',(500,400))
            f.alpha_composite(im.crop(union).resize((w,h),Image.Resampling.LANCZOS),(x,y))
            frames.append(f)
        sheet=Image.new('RGBA',(4000,400))
        for i,f in enumerate(frames):sheet.alpha_composite(f,(i*500,0))
        dest=OUT/f'elite_chu_attack_{skill}.webp'
        sheet=clean_output(sheet);sheet.save(dest,quality=92,method=6)
        first=bbox(frames[0]);first_h=box_h(first)
        # Foot center uses the bottom 12% of the standing frame, not the sword.
        aa=np.asarray(frames[0])[:,:,3]; yy,xx=np.where((aa>128)&(np.indices(aa.shape)[0]>first[3]-first_h*.12))
        ox=float((xx.min()+xx.max())/2)/500
        meta={'file':str(dest.relative_to(PUBLIC)),'jobId':job,'picks':picks,'mirrored':mirror,'frameCount':8,'frameWidth':500,'frameHeight':400,'frameMs':85,'hitFrame':5,'originX':round(ox,5),'scale':round(371/first_h,5),'figureHeight':first_h}
        result[skill]=meta
        board=Image.new('RGB',(2000,400),'#282d38')
        for i,f in enumerate(frames):
            board.paste(f.resize((250,200)),(i%8*250,0),f.resize((250,200)))
            ImageDraw.Draw(board).text((i*250+5,4),f'{skill} f{i} / source {picks[i]}',fill='white')
        board.save(EVIDENCE/f'{skill}-strip.jpg',quality=95)
        gif=[]
        for f in frames:
            b=Image.new('RGB',(500,400),'#282d38');b.paste(f,(0,0),f);b.thumbnail((300,240));gif.append(b)
        gif[0].save(EVIDENCE/f'{skill}.gif',save_all=True,append_images=gif[1:],duration=130,loop=0)
        evidence.append(gif)
    return result


def check():
    meta=json.loads(DATA.read_text())
    for path in [*(OUT/'elite-chu').glob('*.png'),OUT/'heads/elite_chu.png',*OUT.glob('elite_chu_attack_*.webp')]:
        im=Image.open(path).convert('RGBA')
        assert max(im.size)<=4096,(path,im.size)
        if im.width==4000:
            assert im.height==400
            frames=[im.crop((i*500,0,(i+1)*500,400)) for i in range(8)]
        else:frames=[im]
        for f in frames:
            if path.name=='elite_chu.png': continue
            a=np.asarray(f); assert not np.any(a[[0,-1],:,3]>0),(path,'top/bottom')
            assert not np.any(a[:,[0,-1],3]>0),(path,'sides')
            edge=(a[:,:,3]>0)&(a[:,:,3]<245)
            g=a[:,:,1].astype(int)-np.maximum(a[:,:,0],a[:,:,2])
            assert not np.any(g[edge]>25),(path,'green fringe',g[edge].max())
        print(path.relative_to(ROOT),im.size)
    print('PASS all dimensions, alpha edges, despill and 4096 texture limit')


if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('mode',choices=['build','check']);args=p.parse_args()
    if args.mode=='build':
        EVIDENCE.mkdir(exist_ok=True,parents=True)
        data={'sourceImageJob':'imye40tqz371acd','spriteProject':PROJECT,'static':static_art(),'skills':skills()}
        DATA.parent.mkdir(exist_ok=True,parents=True);DATA.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')
    else:check()
