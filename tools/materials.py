"""Generate seamless brushed alloy and weathered concrete from seeded fields."""
import numpy as np
from PIL import Image,ImageFilter,ImageDraw
from pathlib import Path
out=Path(__file__).resolve().parents[1]/'public/materials'
out.mkdir(parents=True,exist_ok=True)
rng=np.random.default_rng(706)
n=1024
def field(k):
    # Interpolate a periodic grid with a smooth cosine kernel.
    grid=rng.uniform(-1,1,(k,k));t=np.arange(n)*k/n
    a=t.astype(int);b=(a+1)%k;s=(1-np.cos((t-a)*np.pi))*.5
    rows=grid[:,a]*(1-s)+grid[:,b]*s
    return rows[a,:]*(1-s[:,None])+rows[b,:]*s[:,None]
for name in ['alloy','concrete']:
    macro=field(8)*.55+field(24)*.3+field(64)*.15
    grain=rng.normal(0,.065,(n,n))
    scars=Image.new('L',(n,n));pen=ImageDraw.Draw(scars)
    for i in range(1100):
        x,y=rng.integers(10,n-60,2);length=rng.exponential(10)
        pen.line((x,y,x+length,y+rng.normal(0,length*.13)),fill=int(rng.integers(25,160)))
    wear=np.asarray(scars)/255.
    if name=='alloy':
        oxidation=np.clip((macro-.03)*3.3,0,1)
        value=.54+macro*.17+grain*.38+rng.normal(0,.014,(n,1))+wear*.22
        col=np.stack([value+.09*oxidation,value-.135*oxidation,value-.18*oxidation],axis=-1)
        height=macro*.16+grain*.24-wear*.35
        rough=.35+macro*.22+oxidation*.28+wear*.15
    else:
        value=.56+macro*.26+grain; col=np.stack([value*1.04,value,value*.95],axis=-1)
        height=macro*.42+grain*.65
        rough=.70+macro*.20
    dx=(np.roll(height,1,1)-np.roll(height,-1,1))*2
    dy=(np.roll(height,1,0)-np.roll(height,-1,0))*2
    norm=np.stack([dx,dy,np.ones_like(dx)],axis=-1);norm/=np.linalg.norm(norm,axis=-1,keepdims=True)
    for suffix,data in [('base',col),('normal',norm*.5+.5),('rough',rough)]:
        Image.fromarray((np.clip(data,0,1)*255).astype('uint8')).save(out/f'{name}-{suffix}.jpg',quality=90)
