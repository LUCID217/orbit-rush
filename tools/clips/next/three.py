# Three openings on one run (seed 565): gold / near miss / world flip. python3 three.py g|a|b  -> <v>clean.mp4, <v>.wav (rough, 540 upscaled)
import sys,os,subprocess,numpy as np
from PIL import Image
v=sys.argv[1]; S='/home/claude/or-next/shots/'; L51,TAP,BURST,END=53,65,82,360; c=lambda i:f'{S}c565/frames/{i:05d}.jpg'; s=lambda i:f'{S}a565/frames/{i:05d}.jpg'
A=np.fromfile(S+'c565/audio.f32',np.float32).reshape(-1,2); fr=800; cut=lambda a,b:A[a*fr:b*fr]
if v=='b': P=[(c(i),1) for i in range(0,END)]; snd=cut(0,END)
if v=='g': P=[(c(i),1) for i in range(L51-14,END)]; snd=cut(L51-14,END)
if v=='a':
    n=len(os.listdir(S+'a565/frames'))-1; P=[(c(i),1) for i in range(L51-2,TAP)]
    for j in range(n): t=j/n; P.append((s(j),1+.75*t*t*(3-2*t)))
    for i in range(BURST,END): t=min(1,(i-BURST)/12); P.append((c(i),1+.75*(1-t)**2))
    x=cut(TAP,BURST); x.tofile('/tmp/x.f32'); r=(BURST-TAP)/n
    subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar','48000','-ac','2','-i','/tmp/x.f32','-af',f'atempo={r**.5},atempo={r**.5}','-f','f32le','/tmp/y.f32'],check=True)
    y=np.fromfile('/tmp/y.f32',np.float32).reshape(-1,2); z=np.zeros((n*fr,2),np.float32); m=min(len(z),len(y)); z[:m]=y[:m]; snd=np.vstack([cut(L51-2,TAP),z,cut(BURST,END)])
T=len(P)+120; o=np.zeros((T*fr,2),np.float32); m=min(len(o),len(snd)); o[:m]=snd[:m]; o[m-4800:m]*=np.linspace(1,0,4800)[:,None]; o.tofile(f'/tmp/{v}.f32')
subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar','48000','-ac','2','-i',f'/tmp/{v}.f32',S+v+'.wav'],check=True)
e=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s','1080x1920','-r','60','-i','-','-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p','-c:v','libx264','-preset','ultrafast','-crf','12','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',S+v+'clean.mp4'],stdin=subprocess.PIPE)
for f,z in P:
    im=Image.open(f).convert('RGB'); w,h=im.size; W,H=w/z,h/z; cx,cy=.50*w,.40*h; x=min(max(0,cx-W/2),w-W); y=min(max(0,cy-H*.42),h-H); e.stdin.write(im.resize((1080,1920),Image.BICUBIC,box=(x,y,x+W,y+H)).tobytes())
e.stdin.close(); e.wait(); print(len(P))
