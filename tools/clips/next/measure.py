# same measure as attention.md: 270x480 grey, mean change per picture, 50 ms slices; calm = lowest slice in the 0.2 s before a landing
import sys,glob,numpy as np
from PIL import Image
d,st,L=sys.argv[1],int(sys.argv[2]),[int(x) for x in sys.argv[3].split(',')]
F=[np.asarray(Image.open(f).convert('L').resize((270,480),Image.BILINEAR),np.float32) for f in sorted(glob.glob(d+'/frames/*.jpg'))[st:st+361]]
m=[0]+[float(abs(F[i]-F[i-1]).mean()) for i in range(1,len(F))]; b=[np.mean(m[i:i+3]) for i in range(0,360,3)]; lt=[f.mean() for f in F]
print('per second move',[round(float(np.mean(m[i:i+60])),1) for i in range(0,360,60)],'light',[round(float(np.mean(lt[i:i+60]))) for i in range(0,360,60)])
for l in L: l-=st; print(f'{l/60:.2f}s calm before {min(m[max(1,l-10):l]) if l>1 else 0:.1f} peak after {max(b[l//3:l//3+7]):.1f} light {lt[max(0,l-2)]:.0f}->{max(lt[l:l+15]):.0f}')
