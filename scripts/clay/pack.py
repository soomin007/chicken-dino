# 구운 그림을 기획서와 페이지에 넣을 크기로 묶는다. 쓰는 법은 bake.mjs 맨 위에 있다
from PIL import Image, ImageFilter, ImageDraw
import json, os
import numpy as np
O=os.environ.get('CLAY_OUT') or os.path.join(os.path.dirname(os.path.abspath(__file__)),'out'); O=O.replace('\\','/').rstrip('/')+'/'
P=O+'page/img/'; W=O+'walk/'; os.makedirs(P,exist_ok=True); os.makedirs(O+'page/walk',exist_ok=True)
info=json.load(open(W+'walk.json')); S=info['states']; N=info['frames']
def save(im,name,q=82): im.save(P+name,'WEBP',quality=q,method=6); print(name,im.size,os.path.getsize(P+name)//1024,'KB')
# 싸움 화면과 네 컷
save(Image.open(O+'scene_battle.png').convert('RGB').crop((8,0,1592,891)),'battle.webp',84)
for i in range(4): save(Image.open(O+f'scene_p{i+1}.png').convert('RGB'),f'egg{i+1}.webp',82)
four=Image.new('RGB',(1620,1020),(255,255,255))
for i in range(4): four.paste(Image.open(O+f'scene_p{i+1}.png').convert('RGB'),((i%2)*820,(i//2)*520))
save(four,'egg-rule.webp',80)
# 걷는 그림에서 한 장
def cell(breed,state,f=1,scale=1.0):
    b=info['breeds'][breed]; im=Image.open(f"{W}{breed}_{state or '0'}.png").convert('RGBA').crop((f*b['w'],0,(f+1)*b['w'],b['h']))
    a=np.asarray(im).copy(); ramp=np.clip(np.minimum(np.arange(b['w']),b['w']-1-np.arange(b['w']))/34.0,0,1); a[...,3]=(a[...,3]*ramp[None,:]).astype(np.uint8); im=Image.fromarray(a)
    if scale!=1.0: im=im.resize((round(im.width*scale),round(im.height*scale)),Image.LANCZOS)
    return im,b['ax']*scale,b['ay']*scale
SKY=(169,199,203)
def row(items,w,h,ground,bg=SKY):
    o=Image.new('RGBA',(w,h),bg+(255,)); d=ImageDraw.Draw(o); d.rectangle((0,ground-34,w,h),fill=(150,184,186,255))
    for breed,state,x,f,s in items:
        im,ax,ay=cell(breed,state,f,s); o.alpha_composite(im,(round(x-ax),round(ground-(im.height-ay)))) if x-ax>=0 else o.alpha_composite(im.crop((round(ax-x),0,im.width,im.height)),(0,round(ground-(im.height-ay))))
    return o.convert('RGB')
Z={'chick':1.55,'fighter':1.0,'hen':1.0,'giant':0.98}
two=Image.new('RGB',(2020,860),(255,255,255))
for i,(b,z) in enumerate(Z.items()):
    im=row([(b,'',150,1,z),(b,'aabb',555,1,z),(b,'bbaa',985,1,z)],1200,500,452); save(im,f'breed-{b}.webp',84); two.paste(im.resize((1000,417),Image.LANCZOS),((i%2)*1020,(i//2)*437))
save(two.crop((0,0,2020,854)),'breeds.webp',82)
save(row([('giant','',135,1,.74),('giant','b',430,1,.76),('giant','bb',745,1,.78),('giant','bba',1070,1,.80),('giant','bbaa',1405,1,.82),('giant','bbaa',1850,1,1.12)],2100,520,476),'stages.webp',84)
# 무대가 뒤로 물러나면 잘린 구름의 그림자만 보이므로, 산마루 위 하늘을 구름 없는 띠의 색으로 다시 칠한다
def clean_sky(f):
    a=np.asarray(f).astype(float); H,W,_=a.shape; b=np.asarray(f.filter(ImageFilter.GaussianBlur(2))).astype(float); edge=[]
    for x in range(W):
        y,run=430,0
        while y>0 and run<6: run=run+1 if b[y,x,2]-b[y,x,1]>4 else 0; y-=1
        edge.append(y+7 if run>=6 else 0)
    e=np.convolve(np.pad(np.array(edge,float),4,mode='edge'),np.ones(9)/9,'valid'); band=a[:,930:1110].mean(1); yy=np.arange(H); ref=band.copy()
    for c in range(3): ref[:,c]=np.polyval(np.polyfit(yy[:300],band[:300,c],3),np.clip(yy,0,340))
    m=np.clip((e[None,:]-yy[:,None])/3.0,0,1)[...,None]; noise=np.random.default_rng(3).normal(0,1.6,(H,W,1))
    return Image.fromarray(np.clip(a*(1-m)+(ref[:,None,:]+noise)*m,0,255).astype('uint8'))
# 코덱스가 그린 것은 의뢰해서 받은 원본(out/codex/lineup.png, walk.png)이 있을 때만 다시 묶는다
if os.path.exists(O+'codex/lineup.png'):
    c=Image.open(O+'codex/lineup.png').convert('RGB'); save(c.crop((0,240,1536,830)),'codex-lineup.webp',84)
    wk=Image.open(O+'codex/walk.png').convert('RGB'); a=np.asarray(wk).astype(int); runs=[(12,256),(269,493),(525,748),(780,1021),(1036,1261),(1292,1516)]
    sheet=Image.new('RGB',(6*280,350),(255,255,255))
    for i,(s,e) in enumerate(runs):
        sub=a[330:480,s:e]; red=(sub[...,0]>150)&(sub[...,1]<80)&(sub[...,2]<80); cx=int(np.where(red)[1].mean())+s
        sheet.paste(wk.crop((s-3,328,e+3,662)),(i*280+184-(cx-s)-3,8))   # 칸마다 닭 한 마리를 통째로 옮기고 턱볏 자리를 맞춘다
    save(sheet,'codex-walk.webp',86)
b=info['breeds']['giant']; k=0.78; cw,ch=round(b['w']*k),round(b['h']*k); mine=Image.new('RGBA',(8*280,350),(255,255,255,255))
for f in range(8):
    im,ax,ay=cell('giant','bb',f,k); lay=Image.new('RGBA',(280,350),(0,0,0,0)); x=round(172-ax); y=round(334-(im.height-ay)); lay.paste(im,(x,y)); mine.alpha_composite(lay,(f*280,0))
save(mine.convert('RGB'),'code-walk.webp',86)
# 몸 바꿔 보기: 품종마다 다섯 묶음
G=[('1',S[0:3]),('2',S[3:7]),('3',S[7:15]),('4a',S[15:23]),('4b',S[23:31])]; k=0.75; meta={'n':N,'stride':info['stride'],'pu':round(k/info['unit'],3),'g':{g:st for g,st in G},'b':{}}
tot=0
for br,b in info['breeds'].items():
    cw,ch=round(b['w']*k),round(b['h']*k); meta['b'][br]={'w':cw,'h':ch,'ax':round(b['ax']*k),'ay':round(b['ay']*k)}
    ramp=np.clip(np.minimum(np.arange(cw),cw-1-np.arange(cw))/26.0,0,1)
    for g,st in G:
        o=Image.new('RGBA',(cw*N,ch*len(st)),(0,0,0,0))
        for r,s in enumerate(st):
            im=Image.open(f"{W}{br}_{s or '0'}.png").convert('RGBA')
            for f in range(N):
                c=im.crop((f*b['w'],0,(f+1)*b['w'],b['h'])).resize((cw,ch),Image.LANCZOS); q=np.asarray(c).copy(); q[...,3]=(q[...,3]*ramp[None,:]).astype(np.uint8); o.paste(Image.fromarray(q),(f*cw,r*ch))
        n=f'{O}page/walk/{br}-{g}.webp'; o.save(n,'WEBP',quality=62,method=6,alpha_quality=60); tot+=os.path.getsize(n); print(n,o.size,os.path.getsize(n)//1024,'KB')
print('걷는 그림 합',tot//1024,'KB'); json.dump(meta,open(O+'page/walk/meta.json','w'))
# 무대: 들판과 알
f=Image.open(O+'field.png').convert('RGB'); px=3200/26; fl=round(3.25*px); top=f.height-fl-round(6.3*px); bot=f.height-fl+round(1.55*px)
top=0; bot=f.height-fl+round(1.9*px); f=f.crop((0,top,3200,bot)); f=f.resize((2080,round(f.height*2080/3200)),Image.LANCZOS); save(clean_sky(f),'field.webp',78); print('들판 바닥줄',round(1.9*80),'px 위')
at=json.load(open(O+'atlas.json'))
for n in ('eggBrown','eggCrackB','eggShellB','weaselRun'):
    im=Image.open(O+n+'.png'); a=at[n]; k2=0.0082*60; bb=im.getbbox(); im2=im.resize((round(im.width*k2*1.4),round(im.height*k2*1.4)),Image.LANCZOS); im2.save(P+n+'.webp','WEBP',quality=84,method=6); print(n,im2.size,'바닥',round(a['ax']*k2*1.4),round(a['ay']*k2*1.4))
# 기획서 문서가 부르는 그림은 docs 로도 옮긴다
import shutil
DOC=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..','docs','images'); os.makedirs(DOC,exist_ok=True)
for n in ('battle','egg-rule','breeds','stages','codex-lineup','codex-walk','code-walk'):
    if os.path.exists(P+n+'.webp'): shutil.copy(P+n+'.webp',DOC)
