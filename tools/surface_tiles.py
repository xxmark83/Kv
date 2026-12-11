"""Generate independent periodic color and packed normal/roughness maps for the world renderer."""
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

size = 512
out = Path(__file__).resolve().parents[1] / 'public/materials/world'
out.mkdir(parents=True, exist_ok=True)
rng = np.random.default_rng(108)
y, x = np.indices((size, size))
def noise(count):
    grid = rng.normal(0, 1, (count, count))
    t = np.arange(size)*count/size
    a = t.astype(int)
    b = (a+1)%count
    f = (1-np.cos(np.pi*(t-a)))*.5
    rows = grid[:, a]*(1-f)+grid[:, b]*f
    return rows[a]*(1-f[:, None])+rows[b]*f[:, None]
def ramp(dist, width):
    t = np.clip(dist/width, 0, 1)
    return t*t*(3-2*t)
def panel_distance(px, py, w, h, radius):
    ax = abs(px)-w/2+radius
    ay = abs(py)-h/2+radius
    return -(np.hypot(np.maximum(ax, 0), np.maximum(ay, 0))+np.minimum(np.maximum(ax, ay), 0)-radius)
def save(name, value):
    Image.fromarray((np.clip(value,0,1)*255).astype('uint8')).save(out/(name+'.png'),optimize=True)

for name in ['bulkhead', 'deck', 'machine', 'rock']:
    macro=noise(4)*.50+noise(12)*.32+noise(34)*.18
    fines=noise(96)*.35+rng.normal(0,.35,(size,size))
    rough=np.clip(.53+macro*.12, .28,.8)
    scars=Image.new('L',(size,size)); pen=ImageDraw.Draw(scars)
    for k in range(650):
        sx,sy=rng.integers(0,size,2)
        dx=rng.exponential(9); dy=dx*rng.normal(-.28,.19)
        for ox in (-size,0,size):
            for oy in (-size,0,size):
                pen.line((sx+ox,sy+oy,sx+ox+dx,sy+oy+dy),fill=int(rng.integers(40,190)))
    scratches=np.asarray(scars)/255.
    if name=='rock':
        ridge=1-abs(noise(6)*.52+noise(21)*.22+noise(53)*.09)
        strata=np.cos(2*np.pi*(x*2/size+y*4/size)+noise(5)*1.8+noise(17)*.40)
        split=np.maximum(0,(strata-.68)/.32)**1.5
        height=macro*2.7+ridge*2.8+fines*.65-split*2.1
        value=.52+macro*.085+fines*.072+ridge*.095
        moss=np.clip(macro*1.3+ridge*.32-.21,0,1)
        value-=split*.075
        color=value[:,:,None]*[.92,.88,.79]+moss[:,:,None]*[-.15,.016,-.20]
        rough=.84+fines*.04
    else:
        px=x%256-128;py=y%256-128
        if name=='bulkhead':px=(x+(y//256)*128)%256-128
        seam=panel_distance(px,py,251,251,12)
        top=ramp(seam,5)
        height=top*3.1-scratches*.65+fines*.08
        value=.46+.11*top+.048*macro+.029*fines+scratches*.18
        # Recessed fasteners retain a lip and tool slot at close range.
        bx=abs(px)-112;by=abs(py)-112;r=np.hypot(bx,by)
        height-=2.2*(1-ramp(r-4,2));height+=1.3*(1-ramp(r-2.8,1))
        value-=.21*(1-ramp(r-4,2))
        value+=.12*(1-ramp(r-2.7,1))
        slot=(abs(bx+by)<.93)&(r<3)
        height-=slot*.8;value-=slot*.17
        if name=='deck':
            tread=np.maximum(0,1-abs(((x+y+16)%32)-16)/3.3)*ramp(12-abs(((x-y+((x+y)//32%2)*14)%32)-16),3)
            height+=tread*1.6*top;value+=tread*.10*top
        if name=='machine':
            vent=panel_distance(abs(px)-55,(py+8)%16-8,83,7,3)
            slot=ramp(vent,2)*ramp(94-abs(py),6)
            height-=slot*2.8;value-=slot*.24
        oxide=np.clip((macro-.26)*.65+(.6-top)*.34,0,.8)
        color=value[:,:,None]*([.89,.97,1.] if name!='machine' else [.74,.84,.83])
        color+=oxide[:,:,None]*[.16,-.075,-.15]
        if name=='bulkhead':
            # Small service markings, worn through the same independent paint mask.
            edge=panel_distance(px,py,239,239,10)
            stripe=(edge>1)&(edge<5)&(px<-66)&(abs(py)<80)&(((px+py)%30)<17)
            wear=np.clip(.76+macro*.32-fines*.34,0,1)*stripe
            color=color*(1-wear[:,:,None]) + wear[:,:,None]*[.71,.42,.14]
        rough=np.clip(rough+oxide*.31-scratches*.18,.2,.9)
    dx=(np.roll(height,1,1)-np.roll(height,-1,1))*.52
    dy=(np.roll(height,1,0)-np.roll(height,-1,0))*.52
    mag=np.sqrt(dx*dx+dy*dy+1)
    save(name,color);save(name+'-surface',np.stack([dx/mag*.5+.5,dy/mag*.5+.5,rough],axis=-1))
