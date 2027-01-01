from PIL import Image, ImageFilter
import numpy as np, os
from collections import deque
ids=['lin','zhou','xu','shen','bai','song','cheng','wan','luo','wen','hao','zhu','liu','han','jia','shao','luo2','han2']
outdir='src/v2/assets/portraits'; prevdir='tools/portraits-src/preview'; os.makedirs(prevdir,exist_ok=True)
for id in ids:
    src=Image.open(f'docs/portraits-source/raw-{id}.jpg').convert('RGB')
    # small mask for BFS
    m=src.resize((512,768),Image.LANCZOS); a=np.asarray(m).astype(np.float32)
    r,g,b=a[...,0],a[...,1],a[...,2]; mx=np.maximum(r,b); ex=g-mx
    green=(ex>50)&(g>130)
    h,w=green.shape; bg=np.zeros((h,w),bool); dq=deque()
    for x in range(w):
        for y in (0,h-1):
            if green[y,x] and not bg[y,x]: bg[y,x]=True; dq.append((y,x))
    for y in range(h):
        for x in (0,w-1):
            if green[y,x] and not bg[y,x]: bg[y,x]=True; dq.append((y,x))
    while dq:
        y,x=dq.popleft()
        for dy,dx in ((1,0),(-1,0),(0,1),(0,-1)):
            yy,xx=y+dy,x+dx
            if 0<=yy<h and 0<=xx<w and green[yy,xx] and not bg[yy,xx]:
                bg[yy,xx]=True; dq.append((yy,xx))
    # dilate bg a bit to eat green fringe; then smooth
    bgi=Image.fromarray((bg*255).astype(np.uint8))
    bgi=bgi.filter(ImageFilter.MaxFilter(7)).filter(ImageFilter.GaussianBlur(1.2))
    alpha=np.asarray(bgi).astype(np.float32)/255.0
    alpha=1.0-np.clip((alpha-0.18)/0.64,0,1)   # tighten transition; alpha=1 is foreground
    al=Image.fromarray((alpha*255).astype(np.uint8)).resize((1024,1536),Image.LANCZOS)
    # rgb upscale + despill
    big=src.resize((1024,1536),Image.LANCZOS).filter(ImageFilter.UnsharpMask(radius=1.6,percent=65,threshold=3))
    aa=np.asarray(big).astype(np.float32); r,g,b=aa[...,0],aa[...,1],aa[...,2]; mx=np.maximum(r,b); ex=g-mx
    g2=g-np.clip(ex,0,None)*0.92
    aa2=np.stack([r,g2,b],axis=-1).clip(0,255).astype(np.uint8)
    rgba=np.dstack([aa2,np.asarray(al)]).astype(np.uint8)
    im=Image.fromarray(rgba,'RGBA')
    # clear watermark strip (bottom ~9.5%) -> alpha 0
    arr=np.array(im); arr[int(1536*0.905):,:,3]=0; im=Image.fromarray(arr,'RGBA')
    im.save(f'{outdir}/{id}.png',optimize=True)
    # preview on dark warm background
    bk=Image.new('RGB',(1024,1536),(26,19,14)); bk.paste(im,(0,0),im); bk.thumbnail((256,384)); bk.save(f'{prevdir}/{id}.jpg',quality=90)
print('done')



