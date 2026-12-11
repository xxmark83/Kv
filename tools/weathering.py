"""Generate the shared 2K tile. R corrosion, G capillary film, B micro-height."""
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

size = 2048
rng = np.random.default_rng(116)
def periodic(count):
    grid = rng.standard_normal((count,count), dtype=np.float32)
    uv = np.arange(size,dtype=np.float32)*count/size
    a = uv.astype(int)
    b = (a+1)%count
    t = (.5-.5*np.cos((uv-a)*np.pi)).astype(np.float32)
    rows = grid[:,a]*(1-t)+grid[:,b]*t
    return rows[a]*(1-t[:,None])+rows[b]*t[:,None]

cloud = periodic(5)*.49+periodic(12)*.27+periodic(26)*.23
grain = periodic(96)*.35+periodic(234)*.25+periodic(524)*.21
pits = np.clip((grain+.54*cloud-.37)*1.75,0,1)
scars = Image.new('L',(size,size))
pen = ImageDraw.Draw(scars)
for i in range(7800):
    x,y=rng.integers(0,size,2)
    dx=rng.exponential(17)
    dy=dx*rng.normal(-.42,.3)
    v=int(rng.integers(45,241))
    for ox in [0,-size]:
        for oy in [0,size,-size]:
            pen.line((x+ox,y+oy,x+dx+ox,y+dy+oy),fill=v,width=1+(i%17==0))
rough = rng.standard_normal((size,size),dtype=np.float32)*.055
metal = .5+grain*.14+rough-pits*.22+np.asarray(scars)/460.
water = .5+.29*cloud+.085*grain+.5*rough
packed = np.stack([pits,water,metal],axis=-1)
file = Path(__file__).resolve().parents[1]/'public/materials/weathering.jpg'
Image.fromarray(np.uint8(np.clip(packed,0,1)*255)).save(file,quality=91,subsampling=0)
