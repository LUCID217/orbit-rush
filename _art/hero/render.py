"""Orbit Rush. Orthographic Cycles masters, rendered against transparent film.
Run from repo root: blender -b -t 6 -P _art/hero/render.py
Set ORBIT_SIZE, ORBIT_SAMPLES or ORBIT_PART for fast material proofs.
"""
import bpy as b, os, math, random
from math import sin, cos, pi, tau
from mathutils import Vector
from pathlib import Path
out=Path.cwd()/'renders'
out.mkdir(exist_ok=True)
size=int(os.getenv("ORBIT_SIZE","1024"))
rng=random.Random(217)
b.ops.wm.read_factory_settings(use_empty=True)
sc=b.context.scene
sc.render.engine='CYCLES'
sc.cycles.samples=int(os.getenv("ORBIT_SAMPLES","72"))
sc.cycles.use_denoising=False
sc.cycles.max_bounces=5
sc.cycles.sample_clamp_indirect=3
sc.render.resolution_percentage=100
sc.render.image_settings.file_format='PNG'
sc.render.image_settings.color_mode='RGBA'
sc.render.film_transparent=True
sc.world=b.data.worlds.new("Dark room")
sc.world.color=(.052,.04,.115)
sc.view_settings.view_transform='AgX'
sc.view_settings.look='AgX - Very High Contrast'
def mat(name,col,metal=0,rough=.24,light=0):
    m=b.data.materials.new(name)
    m.use_nodes=True
    p=m.node_tree.nodes.get("Principled BSDF")
    for k,v in [('Base Color',(*col,1)),('Metallic',metal),('Roughness',rough),('Emission Color',(*col,1)),('Emission Strength',light)]:
        p.inputs[k].default_value=v
    return m
gold=mat("Electrum",(.98,.54,.13),.94,.19,.24)
rim=mat("Champagne", (1,.74,.36),.92,.13,.54)
bronze=mat("Dark gold",(.47,.18,.046),.97,.22)
ink=mat("Midnight lacquer",(.029,.016,.063),.68,.18)
plum=mat("Berry metal",(.19,.013,.085),.8,.22)
pink=mat("Fuchsia",(1,.009,.39),.22,.18,1.45)
ice=mat("Arc",(.035,.42,1),.15,.15,2.4)
blue=mat("Sapphire",(.008,.086,.56),.57,.2,.6)
hot=mat("Lamp",(1,.53,.11),.18,.14,11)
white=mat("Diamond",(1,.87,.65),.14,.1,13)
gems=[mat("Gem"+str(i),c,.53,.12,.095) for i,c in enumerate([(.22,.018,.88),(.015,.32,1),(.71,.012,.31)])]
cam=b.data.cameras.new('Board')
eye=b.data.objects.new('Eye',cam)
sc.collection.objects.link(eye)
sc.camera=eye
cam.type='ORTHO'
cam.ortho_scale=2.22
def camera(a):
    a=math.radians(a)
    eye.location=(0,-6*sin(a),6*cos(a))
    eye.rotation_euler=(a,0,0)
def boxlight(pos,tone,power,w,h):
    light=b.data.lights.new("Softbox",'AREA')
    light.shape='RECTANGLE'
    light.size=w
    light.size_y=h
    light.energy=power
    light.color=tone
    o=b.data.objects.new('Studio',light)
    sc.collection.objects.link(o)
    o.location=pos
    o.rotation_euler=(-Vector(pos)).to_track_quat('-Z','Y').to_euler()
boxlight((-2,1.6,3.2),(1,.85,.64),180,1.9,.52)
boxlight((2.4,1.2,1.8),(.46,.65,1),90,1.5,.35)
boxlight((1,-3,.35),(1,.43,.13),85,1,.65)
boxlight((-.7,2.8,.4),(.49,.27,1),120,2,.48)
boxlight((-2,-2,.9),(1,.74,.34),55,.35,1.4)
boxlight((0,0,-3),(.36,.21,1),60,1,.9)
def mesh(name,V,F,m,smooth=False):
    data=b.data.meshes.new(name)
    data.from_pydata(V,[],F)
    data.materials.append(m)
    if smooth:
        for p in data.polygons:p.use_smooth=True
    obj=b.data.objects.new(name,data)
    sc.collection.objects.link(obj)
    return obj
def point(r,a,z):
    return (r*cos(a),r*sin(a),z)
def lathe(m,profile,segments=384,center=(0,0,0),angle=0,smooth=False):
    v=[];f=[]
    for i in range(segments):
        for r,z in profile:
            v.append(Vector(point(r,angle+tau*i/segments,z))+Vector(center))
    n=len(profile)
    for i in range(segments):
        for j in range(n):
            a=i*n;d=((i+1)%segments)*n;k=(j+1)%n
            f.append((a+j,d+j,d+k,a+k))
    return mesh(m.name,v,f,m,smooth)
def band(m,r,w,z,h,bevel=.0025):
    a,b=r-w/2,r+w/2
    v=min(bevel,w*.3,h*.35)
    lathe(m,[(a,z-h+v),(a+v,z-h),(b-v,z-h),(b,z-h+v),(b,z-v),(b-v,z),(a+v,z),(a,z-v)])
def tube(m,r,z,w):
    lathe(m,[(r+w*cos(t*tau/12),z+w*sin(t*tau/12)) for t in range(12)],smooth=True)
def block(m,r,a,z,l,w,h):
    V=[]
    for dz in [-1,1]:
        for x,y in [(-1,-1),(1,-1),(1,1),(-1,1)]:
            p=Vector(point(r+x*l/2,a,z+h*dz/2))+Vector(point(y*w/2,a+pi/2,0))
            V.append(p)
    return mesh(m.name,V,[(3,2,1,0),(4,5,6,7)]+[(i,(i+1)%4,4+(i+1)%4,4+i) for i in range(4)],m)
def stone(r,a,scale,gem,n=8):
    xyz=point(r,a,0)
    lathe(bronze,[(.005,-.042),(.054*scale,-.042),(.06*scale,.017),(.055*scale,.028),(.005,.028)],n,xyz,a)
    lathe(rim,[(.048*scale,.021),(.061*scale,.021),(.061*scale,.028),(.056*scale,.035),(.045*scale,.035)],n,xyz,a)
    V=[];F=[]
    for j,(R,z,t) in enumerate([(.052,.033,0),(.042,.055,.5),(.021,.076,0)]):
        for i in range(n):
            V.append(Vector(xyz)+Vector(point(R*scale,a+tau*(i+t)/n,.031+(z-.031)*scale)))
    for j in range(2):
        for i in range(n):
            x=j*n+i;y=j*n+(i+1)%n
            F.extend([(x,y,x+n),(y,y+n,x+n)])
    F.append(tuple(range(n*2,n*3)))
    mesh("Brilliant",V,F,gem)
def frame():
    # Magenta perimeter and openwork struts. R=1 at the midpoint of the twin rails.
    band(plum,1,.054,-.002,.036)
    for r in [.973,1.027]:tube(bronze,r,-.004,.004)
    for r in [.982,1.018]:tube(pink,r,0,.006)
    for i in range(16):
        a=i*tau/16
        block(bronze,.902,a,-.022,.17,.016,.016)
        block(rim,.902,a,-.013,.17,.004,.002)
        if i%2==0:stone(1,a,1 if i%4==0 else .83,gems[(i//2)%3],4 if i%4==0 else 8)
        else:stone(1,a,.44,rim)
    band(bronze,.81,.119,-.002,.078,.009)
    band(gold,.81,.114,.006,.034,.008)
    band(ink,.81,.062,.008,.012)
    for r in [.756,.864]:tube(rim,r,.004,.006)
    for r in [.778,.842]:tube(gold,r,.01,.005)
    for r in [.759,.86]:tube(bronze,r,-.032,.006)
    for i in range(96):
        a=i*tau/96
        if i%4==0:
            block(gold,.81,a,.012,.058,.045,.014)
            block(hot,.81,a,.022,.041,.031,.007)
            block(white,.81,a,.026,.022,.021,.003)
        else:
            block(gold,.81,a,.011,.04 if i%2==0 else .021,.005,.005)
def rail():
    band(ink,1,.098,0,.064,.01)
    band(blue,1,.073,.005,.02)
    for r in [.956,1.044]:tube(ice,r,.006,.008)
    for i in range(32):
        block(ice if i%4 else white,1,i*tau/32,.011,.016,.023,.009)
def draw(name):
    sc.render.resolution_x=sc.render.resolution_y=size
    if name=='orb':sc.render.resolution_x=sc.render.resolution_y=size//2
    if os.getenv("ORBIT_SAVE_BLEND"):
        sc.render.filepath="//"+name+".png"
        b.ops.wm.save_as_mainfile(filepath=str(out/(name+".blend")),compress=True)
    sc.render.filepath=str(out/(name+'.png'))
    b.ops.render.render(write_still=True)
    for o in list(sc.objects):
        if o.type=="MESH":b.data.objects.remove(o,do_unlink=True)
camera(32)
for key,build in [('frame',frame),('rail',rail)]:
    if os.getenv('ORBIT_PART',key)==key:
        build();draw(key)
def sphere(m,r,z):
    b.ops.mesh.primitive_uv_sphere_add(segments=128,ring_count=64,radius=r,location=(0,0,z))
    o=b.context.object
    o.data.materials.append(m)
    for p in o.data.polygons:p.use_smooth=True
def crystal():
    camera(0)
    for o in list(sc.objects):
        if o.type=="LIGHT":b.data.objects.remove(o,do_unlink=True)
    shell=mat("Celestial glass",(.14,.044,.43),.45,.095)
    nt=shell.node_tree
    p=nt.nodes['Principled BSDF']
    p.inputs['Coat Weight'].default_value=1
    p.inputs['Coat Roughness'].default_value=.075
    ramp=nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements.remove(ramp.color_ramp.elements[1])
    for t,col in [(0,(3,1.5,.8)),(.13,(.69,.37,1)),(.25,(.125,.037,.48)),(.42,(.026,.007,.087)),(.68,(.007,.002,.028)),(.92,(.018,.008,.098)),(.98,(.011,.064,.44)),(.994,(.09,.9,3)),(1,(5,11,15))]:
        e=ramp.color_ramp.elements.new(t) if t else ramp.color_ramp.elements[0]
        e.color=(*col,1)
    lw=nt.nodes.new('ShaderNodeNewGeometry')
    dot=nt.nodes.new("ShaderNodeVectorMath");dot.operation="DOT_PRODUCT"
    nt.links.new(lw.outputs["Normal"],dot.inputs[0])
    nt.links.new(lw.outputs["Incoming"],dot.inputs[1])
    nt.links.new(dot.outputs["Value"],ramp.inputs[0])
    nt.links.new(ramp.outputs['Color'],p.inputs['Emission Color'])
    nt.links.new(ramp.outputs['Color'],p.inputs['Base Color'])
    p.inputs['Emission Strength'].default_value=1.55
    sphere(shell,1,0)
    # Pinpricks in two spiral arms and a loose equatorial starfield.
    for color in [hot,white,ice]:
        v=[];f=[]
        for i in range(265):
            r=rng.uniform(.115,.99)
            a=rng.uniform(0,tau) if i%3==0 else r*6+rng.gauss(0,.28)+pi*(i%2)
            x,y,z=point(r,a,math.sqrt(1-r*r)+.012)
            w=.0015+.010*rng.random()**6;h=w*(1.45 if i%19==0 else 1)
            k=len(v)
            v.extend([(x-w,y,z),(x,y-h,z),(x+w,y,z),(x,y+h,z)])
            f.append(tuple(range(k,k+4)))
        mesh("Stardust",v,f,color)
    for a,r in [(1.94,.39),(1.91,.41),(.42,.86),(4.48,.91)]:
        v=[];f=[]
        for i in range(121):
            t=i/120
            w=.002*sin(pi*t)
            for R in (r-w,r+w):
                v.append(point(R,a+t*1.07,math.sqrt(1-R*R)+.01))
            if i:f.append((2*i-2,2*i-1,2*i+1,2*i))
        mesh("Reflecting arc",v,f,ice if r<.5 else hot)
    boxlight((-2,2.3,1.6),(1,.7,.3),80,1.15,.66)
    boxlight((1.2,-2,.35),(1,.48,.14),66,1.4,.23)
    boxlight((1.55,1.6,.75),(.3,.4,1),82,1.9,.2)
if os.getenv('ORBIT_PART','orb')=='orb':
    crystal();draw('orb')
