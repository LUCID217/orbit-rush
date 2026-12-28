"""Puts the two parts-from-one-run clips together: words, sound and end card on what shootbeat.mjs filmed. 1080x1920, 60 a second (smaller parts are scaled up).
  python3 editbeat.py pixel|listen <parts dir> <script.json> <out.mp4> [--lettering <ets-manager>/marketing/lettering] [--mark <compass png>] [--still 0.2,1.0 --still-to X] [--no-lights]
pixel : one flight in true slow motion, close, up to the catch; then the same run at full speed without a cut in its music. Quiet = the run's own track, muffled then off, for the slow part.
listen: the run from its first landing, no cut. Edge lights = the run's real combo (one rung each, 7 = full), their length = how loud the run's own track is in that moment."""
import sys,os,json,argparse,subprocess,math
ap=argparse.ArgumentParser(description=__doc__,formatter_class=argparse.RawDescriptionHelpFormatter); ap.add_argument('shape'); ap.add_argument('parts'); ap.add_argument('script'); ap.add_argument('out'); ap.add_argument('--lettering',default='/home/claude/ets-manager/marketing/lettering'); ap.add_argument('--mark',default='/home/claude/ets-manager/marketing/brand/ETS_Compass_1080.png'); ap.add_argument('--still'); ap.add_argument('--still-to',default='still'); ap.add_argument('--card',type=float,default=2.1); ap.add_argument('--no-lights',action='store_true'); p=ap.parse_args()
sys.path.insert(0,p.lettering); import numpy as np,cv2; from scipy.signal import butter,sosfilt; from PIL import Image,ImageDraw; import or_titles as T; from clip import *
S=json.load(open(p.script)); C=S['clip']; ev=S['expect']; land=[e for e in ev if e['type']=='landing']; F0=C['startFrame']; SR=48000; FR=800; P=os.path.join; dB=lambda x:10**(x/20)
def img(kind,i): a=cv2.imread(P(p.parts,kind,f'{i:05d}.jpg')); return cv2.cvtColor(a,cv2.COLOR_BGR2RGB)
def look(a,z,cx=540,cy=960,ax=.5,ay=.5):
    """z times closer, with point (cx,cy) of the 1080x1920 picture held at (ax,ay) of the screen as far as the picture reaches"""
    h,w=a.shape[:2]; k=w/1080; ww,hh=1080/z,1920/z; x=min(max(0,cx-ax*ww),1080-ww); y=min(max(0,cy-ay*hh),1920-hh); M=np.float32([[1/(z*k)*k*k,0,x*k],[0,1/(z*k)*k*k,y*k]])
    return cv2.warpAffine(a,M,(1080,1920),flags=(cv2.INTER_AREA if k>z*1.6 else cv2.INTER_CUBIC)|cv2.WARP_INVERSE_MAP,borderMode=cv2.BORDER_REPLICATE),(x,y)
class Mark(T.Card): pass
def maker(l1,l2):          # the studio's compass in place of the old badge
    a=T.ink(l1,T.MB,36,760); b=T.ink(l2,T.MB,32,800,'#d6e6ff','#a9c6ff'); s=112; m=Image.open(p.mark).convert('RGB').resize((540,540),Image.LANCZOS); k=Image.new('L',(540,540)); ImageDraw.Draw(k).ellipse((22,22,518,518),fill=255); m=m.convert('RGBA'); m.putalpha(k); m=m.crop((22,22,518,518)); ImageDraw.Draw(m).ellipse((3,3,492,492),outline=(226,176,98,255),width=9); m=T.down(m,s/496)
    o=Image.new('RGBA',(s+18+max(a.width,b.width),s)); o.alpha_composite(m.crop((0,0,s,s)),(0,0)); o.alpha_composite(a,(s+18,round(s*.29-a.height/2))); o.alpha_composite(b,(s+18,round(s*.72-b.height/2))); return o
T.maker=maker
raw=lambda n:np.fromfile(P(p.parts,n+'.f32'),np.float32).reshape(-1,2)
A,MU=raw('all'),raw('music')*.5; FX=A-MU                                                          # the game's master runs at half: what is left is its landing sounds
def low(x,hz): return sosfilt(butter(4,hz,'low',fs=SR,output='sos'),x,axis=0).astype(np.float32)
hook=lambda t,y=352,size=118:T.Hook(t.split('|'),y,'prism',size=size)
n_card=round(p.card*60)
if p.shape=='pixel':
    CUT=C.get('cut')
    if CUT:                      # picture and landing sounds jump from one landing to a later one; the run's track jumps the same whole number of bars, on a bar line
        d=CUT['to']-CUT['from']; bars=d/112.5; assert abs(bars-round(bars))<1e-6,'cut must be whole bars'; nb=round((CUT['from']-8.16)/112.5-.5); bar=8.16+112.5*nb
        def join(a,at,f): c=round((at-F0)*FR); g=round(d*FR); h=a[:len(a)-g].copy(); h[c:]=a[c+g:]; w=np.linspace(0,1,f)[:,None]; h[c-f:c]=a[c-f:c]*(1-w)+a[c+g-f:c+g]*w; return h
        MU=join(MU,bar+1,480); FX=join(FX,CUT['from'],240); A=MU+FX
    J=json.load(open(P(p.parts,'slow.json'))); nh=C.get('hookPictures',57); xh=np.linspace(0,1,nh); SL=[min(J['drawn']-1,round(v)) for v in (J['drawn']-1)*(1-(1-xh)**C.get('hookEase',1.0))]; assert len(set(SL))==nh,'a hook picture would repeat'; LG=[J['log'][i] for i in SL]; ns=len(SL);   # the crawl a little shorter: two beats from launch to catch
    L=C['landFrame']; nc=C['closePictures']; end=C['cardFrame']-(CUT['to']-CUT['from'] if CUT else 0); play=ns+end-L; K=1080/390; cx,cy=[v*K for v in LG[-1]['edge']]; last=land[-1]['f']-(CUT['to']-CUT['from'] if CUT else 0)
    snd=np.zeros(((play+n_card)*FR,2),np.float32); a0=(L-ns-F0)*FR; m=MU[a0:a0+ns*FR].copy(); t=np.arange(len(m))/len(m); w=np.clip(t/.22,0,1)[:,None]; q=m*(1-w)+low(m,420)*1.6*w; q*=np.interp(t,[0,.3,.85,1],[1.25,1.15,.9,.55])[:,None]; snd[:ns*FR]=q
    r=(C['tapFrame']-F0)*FR; z=FX[r:r+10*FR]*np.linspace(1,0,10*FR)[:,None]*1.3; snd[:len(z)]+=z                                                  # the real launch sound
    b=A[(L-F0)*FR:][:(play+n_card-ns)*FR]; snd[ns*FR:ns*FR+len(b)]=b
    H1=hook('One pixel.'); HT=(0,(ns+C.get('wordsAfter',10))/60); dt=Lay(T.dot(9,'#bff4ff')); dg=Lay(T.dot(26,'#27c9ff')); gl=Lay(T.dot(60,'#ffffff')); gc=Lay(T.dot(110,'#45f0ff'))
    def picture(i):
        u=min(1,(i+1)/ns); z=1.86+.62*u*u*(3-2*u)
        if i<ns:
            f,(x0,y0)=look(img('slow',SL[i]),z,cx+190*(1-smooth(u*1.25)),cy+40*(1-smooth(u*1.25)),.5,.53); at=lambda q:((q[0]*K-x0)*z,(q[1]*K-y0)*z); g=LG[i]; bx,by=at(g['ball']); ex,ey=at(g['past']); D=math.hypot(ex-bx,ey-by); al=smooth((i-1)/6)
            for d in np.arange(80-(i*2.2)%44,D,44): [put(f,l_,bx+(ex-bx)*d/D,by+(ey-by)*d/D,s_,al*(1-.6*d/D),add=True) for l_,s_ in ((dg,1.35),(dt,2.5))]      # where the shot is heading: straight past
            v=(i-ns*.70)/(ns*.30)
            if v>0: X,Y=at(g['edge']); s=.35+.5*v+.12*math.sin(i*.9); put(f,gc,X,Y,s*1.3,.8*v,add=True); put(f,gl,X,Y,s*.55,v,add=True); put(f,gl,X,Y,s*1.5,v*.8,sy=.05,add=True); put(f,gl,X,Y,.05,v*.8,sy=s*1.2,add=True)
            return f
        k=L+i-ns; q=(i-ns-2)/44; e=smooth(q); z=2.48**(1-e); z*=1+.05*smooth((k-last)/(end-last)); 
        if CUT:
            j=k-CUT['from']; v=smooth((k-CUT['from']+34)/34) if j<0 else 1-smooth((j-3)/34); z*=1+.05*v; k+=CUT['to']-CUT['from'] if j>=0 else 0
            if j>=0: q=1-smooth(j/26); dx=CUT['shift'][0]; return look(img('main',k-F0),z,540-dx*q,0,.5,0)[0]
            if e>=1: return look(img('main',k-F0),z,540,0,.5,0)[0]
        a=img('close',k-L) if k-L<nc else img('main',k-F0); return look(a,z,cx+(540-cx)*e,cy*(1-e),.5,.53*(1-e))[0]
    def words(d,t):
        if t<HT[1]: H1.draw(d,t+.14,*(HT[0],HT[1]+.14))                                      # already readable in the first picture
    hero,world='deep_sea','cobalt_magenta'
else:
    TI=C.get('tight'); SRC=list(range(C['cardFrame']-F0+400))
    if TI:      # Shorter waits. New landing beats (sixteenths of the track): the ball circles at 2x or 3x between a landing and the next launch, every landing and shot at real speed. The track is never sped up: a whole bar is dropped on a bar line.
        old=[l['f'] for l in land]; tap={}; [tap.__setitem__(l['f'],max(e['f'] for e in ev if e['type']=='tap' and e['f']<l['f'])) for l in land]; n=len(TI['pos']); new=[round(8.16+7.03125*x) for x in TI['pos']]; new+=[new[-1]+f-old[n-1] for f in old[n:]]; f0=new[0]-TI['lead']; SRC=[old[0]-TI['lead']+i-F0 for i in range(TI['lead'])]
        for a,b,u,v in zip(old,old[1:],new,new[1:]):
            D,Dn=b-a,v-u; x=D-Dn; fly=b-tap[b]+2; st=[1]*Dn
            if x: hi=max(1,Dn-7-fly); sp=[2]*min(3,x)+[3]*(max(0,x-6)//2)+[2]*(max(0,x-3-2*(max(0,x-6)//2))); assert len(sp)<=hi,(a,b,len(sp),hi); k=7+(hi-len(sp))//2; st[k:k+len(sp)]=sp
            assert sum(st)==D; c=a-F0
            for y in st: SRC.append(c); c+=y
        SRC+=[old[-1]-F0+i for i in range(400)]; Mu,Fx=MU,FX; T_=(new[-1]-f0+C['cardFrame']-old[-1]+300)*FR; FX=np.zeros((T_,2),np.float32); fly=[b-tap[b]+2 for b in old]
        for i,(a,u) in enumerate(zip(old,new)):      # each landing keeps its own launch and landing sounds, at their own speed; tails overlap
            x0=max(0,(a-fly[i]-F0)*FR); x1=(old[i+1]-fly[i+1]-F0)*FR if i+1<len(old) else len(Fx); o=Fx[x0:x1].copy(); o[:240]*=np.linspace(0,1,240)[:,None]; o[-960:]*=np.linspace(1,0,960)[:,None]; at=(u-f0)*FR-((a-F0)*FR-x0); 
            if at<0: o=o[-at:]; at=0
            o=o[:T_-at]; FX[at:at+len(o)]+=o
        bar=round((8.16+7.03125*TI['barAt']-f0+1)*FR); sk=round(7.03125*TI['skip']*FR); lead=round((f0-F0)*FR); g=lambda x,n_: np.pad(Mu[max(0,x):x+n_],((max(0,-x),0),(0,0))); MU=np.concatenate([g(lead,bar-480),g(lead+bar-480,480)*np.linspace(1,0,480)[:,None]+g(lead+bar+sk-480,480)*np.linspace(0,1,480)[:,None],Mu[lead+bar+sk:]])
        mv=dict(zip(old,new)); [e.__setitem__('f',mv[e['f']]) for e in ev if e['f'] in mv and e['type'] in('landing','super','superEnd')]; F0=f0; C['cardFrame']=new[-1]+C['cardFrame']-old[-1]
    end=C['cardFrame']; play=end-F0; last=land[-1]['f']; N=(play+n_card)*FR; m=MU[:N].copy(); x=np.zeros((N,2),np.float32); fx=[l['f'] for l in land]; r2=[e['f'] for e in ev if e['type']=='super'][-1]
    pt=[(F0,-7),(fx[0],-6),(fx[1],-4.5),(fx[2],-2),(r2-120,-1.5),(r2-6,-.5),(r2,1.5),(end+200,1.5)]; g=dB(np.interp(np.arange(len(m))/FR+F0,[a for a,_ in pt],[b for _,b in pt]))[:,None]; f=FX[:N]; snd=x; snd[:len(m)]+=m*g; snd[:len(f)]+=f*.9
    mono=np.abs(m.mean(1)); bands=[(20,120),(120,260),(260,520),(520,900),(900,1600),(1600,3200),(5000,16000)]; E=[]
    for a,b in bands: y=sosfilt(butter(2,(a,b),'band',fs=SR,output='sos'),m.mean(1)); y=np.sqrt(np.add.reduceat(y*y,np.arange(0,len(y),FR))/FR); y=y/max(1e-6,np.percentile(y,96)); o=y.copy(); [o.__setitem__(i,max(y[i],o[i-1]*.86)) for i in range(1,len(y))]; E.append(np.clip(o,0,1.15))
    combo=np.ones(play+400); rush=np.zeros(play+400)
    for l in land: combo[max(0,l['f']-F0):]=l['combo']
    on=None
    for e in ev:
        if e['type']=='super': on=e['f']
        if e['type']=='superEnd': rush[on-F0:e['f']-F0+20]=1
    COL=['#2f7dff','#27c9ff','#35f0d8','#8a6bff','#c84dff','#ff4fc0','#ffb347']; bar={c:Lay(Image.fromarray(np.dstack([np.full((60,260,3),T.col(c)).astype(np.uint8),(np.clip(1-np.abs(np.mgrid[-1:1:60j,0:1:260j][0]),0,1)**1.6*np.clip(1-np.mgrid[-1:1:60j,0:1:260j][1],0,1)**.7*255).astype(np.uint8)]),'RGBA')) for c in COL+['#ffd36a','#ffffff']}
    lit=np.zeros((7,)); H1=hook('Listen to|it build.',440,112); H2=hook('One more.',400,112); W1=(0,(fx[2]-F0+6)/60); six=[l['f'] for l in land if l['combo']==6][0]; W2=((six-F0+C.get('oneMoreAfter',16))/60,(r2-F0+4)/60)
    def lights(d,i):
        k=int(combo[i]); full=k>=7
        for r in range(7):
            f0=next((l['f'] for l in land if l['combo']>r),None); on=r<k; y=1210-r*112; age=(F0+i-f0) if on and f0 and i>F0*0 else 99
            if not on: put(d,bar[COL[r]],10,y,.10,.30,sy=.5,add=True); continue
            e=float(E[r][min(i,len(E[r])-1)]); pop=math.exp(-max(0,age)/9) if age>=0 else 0; c='#ffd36a' if rush[i] else COL[r]; s=(.34+.62*e+.7*pop)*(1.35 if rush[i] and full else 1.1 if rush[i] else 1); a=min(1,.55+.4*e+pop)
            for j,q in((-1,.62),(0,1),(1,.70)):
                L=s*q
                for side in(0,1):
                    X=130*L if not side else 1080-130*L; put(d,bar[c] if j else bar['#ffffff' if pop>.5 else c],X,y+j*25,L,a,rot=0 if not side else math.pi,sy=.42,add=True)
    yy,xx=np.mgrid[-1:1:480j,-1:1:270j]; EDGE=cv2.resize((np.clip(np.maximum(np.abs(xx)**3,np.abs(yy)**5*.7),0,1)[...,None]*T.col('#ffb84a')).astype(np.uint8),(1080,1920))
    def glow(d,i):      # RUSH: the screen's edge breathes gold with the track's own kick; full music = twice as strong
        if rush[i]>0: ex=max(0,1-(min([F0+i-f for f in (fx[2],r2) if F0+i>=f] or [99]))/40); a=(.20+.35*float(E[0][min(i,len(E[0])-1)])+.5*ex)*(1 if combo[i]>=7 else .5); d[:]=cv2.add(d,cv2.convertScaleAbs(EDGE,alpha=a))
    def zoom(k):      # a slow push while the shooter waits, back out over the next landings
        g=1+C.get('oneMorePush',.035)*smooth((k-fx[6])/(r2-fx[6]))*(1-smooth((k-r2)/40))+.035*smooth((k-last)/(end-last)); return g
    no=C.get('openPictures',0)
    def picture(i):
        r=SRC[i]
        ne=C.get('openEase',66)
        if i<ne+6: e=smooth((i-6)/ne); x,y,q=C['openAt']; f=look(img('open',r) if r<no-3 else img('main',r),C['openZoom']**(1-e),x+(540-x)*smooth((i-12)/20),y+110*smooth(i/40),.5,q)[0]
        else: f=look(img('main',r),zoom(F0+i),540,0,.5,0)[0]
        p.no_lights or (glow(f,i),lights(f,i)); return f
    i_=[0]
    def words(d,t):
        i_[0]=round(t*60)
        for H,(a,b),o in((H1,W1,.14),(H2,W2,0)):
            if a<=t<b:
                
                if no and H is H1:      # a soft shade behind the line, so it reads while big planets pass under it
                    v=.6*min(1,(b-t)/.2); Y,Xx=np.mgrid[200:690,0:1080].astype(np.float32); g=1-v*np.clip(1.25*np.exp(-((Y-440)/135)**2-((Xx-540)/330)**2),0,1); d[200:690]=(d[200:690]*g[...,None]).astype(np.uint8)
                f=d.copy(); seen=T.rings(f,330,540) if not no or H is not H1 else []; H.draw(d,t+o,a,b+o); T.front(f,d,seen)
    hero,world='lava_magma','galaxy_violet_gold'
total=play+n_card; card=[None]; q=argparse.Namespace(lang='en',hero=f'{p.lettering}/art/or/{hero}.webp',world=world,style='prism')
def frame(i,old=None):
    if i<play: f=np.ascontiguousarray(picture(i)); words(f,i/60); return f
    f=(picture(play-1) if old is None else old).copy(); card[0]=card[0] or T.Card(q); card[0].draw(f,i-play,n_card); return f
if p.still:
    for t in p.still.split(','): Image.fromarray(frame(round(float(t)*60))).save(f'{p.still_to}-{round(float(t)*60):04d}.jpg',quality=92)
    sys.exit()
wav=p.out[:-4]+'.f32'; snd=snd[:total*FR]; snd[-36*FR:]*=np.linspace(1,0,36*FR)[:,None]**1.3
lufs=lambda f:float([l for l in subprocess.run(['ffmpeg','-f','f32le','-ar','48000','-ac','2','-i',f,'-af','ebur128','-f','null','-'],capture_output=True,text=True).stderr.split('Summary')[-1].splitlines() if 'I:' in l][0].split()[1]); gain=0; src=p.out[:-4]+'-pre.f32'; snd.tofile(src); gain=-14-lufs(src)
for _ in range(4):
    subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar','48000','-ac','2','-i',src,'-af',f'volume={gain:.2f}dB,alimiter=limit=0.77:attack=4:release=80:level=false','-f','f32le',wav],check=True); d=-14-lufs(wav)
    if abs(d)<.25: break
    gain+=d
subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar','48000','-ac','2','-i',wav,p.out[:-4]+'.wav'],check=True); w=writer(p.out,p.out[:-4]+'.wav'); old=None
for i in range(total):
    f=frame(i,old); 
    if i==play-1: old=f.copy()
    w.stdin.write(f.tobytes())
w.stdin.close(); assert w.wait()==0; [os.remove(x) for x in(src,wav)]; print(p.out,total,'pictures',round(total/60,2),'s, play',round(play/60,2),'s')
