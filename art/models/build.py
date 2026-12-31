"""Run with Blender --background --factory-startup --python-exit-code 1 --python art/models/build.py"""
from pathlib import Path
from math import sin, cos, pi, tau
from random import Random
import sys
import json
import bpy
import bmesh
from mathutils import Vector as V

sys.dont_write_bytecode = True
sys.path.insert(0,str(Path(__file__).parent))
from surfaces import bake, foliage
import grove
import folk
import settlement
import pasture

out = Path(__file__).resolve().parents[2]/'public/models'
out.mkdir(exist_ok=True,parents=True)
STRAW, WOOD, STONE, LIME = range(4)


class Part:
    """One draw per stateful part. Closed cross sections with per-corner UVs."""
    def __init__(self):
        self.points,self.faces,self.corners = [],[],[]

    def sweep(self, rings, tile, tint=1, smooth=False, roof_uv=None):
        start = len(self.points)
        n = len(rings[0])
        for ring in rings:
            self.points.extend(ring)

        def face(ids,uv,soft=False):
            self.faces.append([start+i for i in ids])
            for idx,(u,v) in zip(ids,uv):
                x,y,z = self.points[start+idx]
                light = tint(idx//n) if callable(tint) else tint
                if isinstance(light,(float,int)):
                    light = (light,)*3
                shade = min(1,.48+max(0,z)*3.5) if tile!=LIME else 1
                self.corners.append((((tile%2+.045+.91*u)/2,(tile//2+.045+.91*v)/2),
                                     tuple(c*shade for c in light)+(1,),soft))
        last = len(rings)-1
        for j in range(last):
            for i in range(n):
                a,b = j*n+i,j*n+(i+1)%n
                u,v = j/last,(j+1)/last
                uv = [(0,u),(1,u),(1,v),(0,v)]
                if roof_uv is not None:
                    lo,hi = roof_uv
                    uv = [(u,lo),(u,hi),(v,hi),(v,lo)]
                elif smooth:
                    uv = [(i/n,u),((i+1)/n,u),((i+1)/n,v),(i/n,v)]
                face([a,b,b+n,a+n],uv,smooth)
        for j in (0,last):
            face([j*n+i for i in range(n)],[(.5+.47*cos(tau*i/n),.5+.47*sin(tau*i/n)) for i in range(n)])

    def finish(self,name):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.points,[],self.faces)
        uv = mesh.uv_layers.new()
        col = mesh.color_attributes.new('Col','FLOAT_COLOR','CORNER')
        for i,(coord,color,_) in enumerate(self.corners):
            uv.data[i].uv = coord
            col.data[i].color = color
        for p in mesh.polygons:
            p.use_smooth = self.corners[p.loop_start][2]
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
        assert name=="leaves" or all(e.is_manifold for e in bm.edges)
        bm.to_mesh(mesh)
        bm.free()
        mesh.update()
        obj = bpy.data.objects.new(name,mesh)
        if hasattr(self,"origin"):
            obj.location = self.origin
        bpy.context.collection.objects.link(obj)
        return len(mesh.loop_triangles)


def beam(part,a,b,width,depth=None,tile=WOOD,tint=.74,hewn=False):
    a,b = V(a),V(b)
    axis = (b-a).normalized()
    right = axis.cross(V((0,0,1)) if abs(axis.z)<.95 else V((1,0,0))).normalized()
    up = axis.cross(right)
    section = [(-1,-1),(1,-1),(1,1),(-1,1)]
    if hewn and near:
        section = [(-1,-.74),(-.72,-1),(.75,-1),(1,-.7),(1,.73),(.71,1),(-.75,1),(-1,.74)]
    def ring(t):
        c = a.lerp(b,t)
        if hewn and near:
            c += right*rng.uniform(-.004,.004)
        return [c+right*(x*width/2)+up*(y*(depth or width)/2) for x,y in section]
    part.sweep([ring(t) for t in ([0,.46,1] if hewn and near else [0,1])],tile,tint)


def stone(part,c,scale,n,layers,tint,angle=0):
    rings = []
    for j in range(layers):
        t = j/(layers-1)
        r = .54+.49*sin(pi*t) if layers>2 else .88
        ring = []
        for i in range(n):
            a = tau*i/n+angle
            k = r*rng.uniform(.84,1.17)
            ring.append((c[0]+scale[0]*cos(a)*k,c[1]+scale[1]*sin(a)*k,c[2]+scale[2]*(2*t-1+rng.uniform(-.13,.13))))
        rings.append(ring)
    part.sweep(rings,STONE,tint,True)


def cottage():
    body,roof,panes,trim = (Part() for _ in range(4))
    # Blender -Y faces the door. Keep a hollow shell for the table's goods.
    beam(body,(-.8,0,.02),(.8,0,.02),1.32,.04)
    for s in (-1,1):
        y = s*.65
        beam(body,(-.8,y,.43),(.8,y,.43),.09,.86,LIME,.94)
        beam(body,(.76*s,-.65,.43),(.76*s,.65,.43),.085,.86,LIME,.94)
        roof.sweep([[(x,-.66,.84),(x,.66,.84),(x,0,1.51)] for x in (.72*s,.795*s)],LIME,.86)
        for z in (.19,.82):
            beam(body,(-.84,y*1.07,z),(.84,y*1.07,z),.078,hewn=True)
            beam(body,(.81*s,-.69,z),(.81*s,.69,z),.08,hewn=True)
        for x in [-.8,-.24,.24,.8]:
            beam(body,(x,y*1.07,.11),(x+.009*s,y*1.07,.86),.084,hewn=True)
        beam(roof,(.81*s,0,.83),(.81*s,0,1.52),.065)
        for d in (-1,1):
            beam(roof,(.81*s,0,1.16),(.81*s,.56*d,.84),.055)
            beam(roof,(.81*s,0,1.52),(.81*s,.72*d,.80),.075,hewn=True)
            beam(body,(.81*s,.44*d,.18),(.81*s,.66*d,.49),.058)
            beam(body,(.60*d,.704*s,.2),(.79*d,.704*s,.46),.055)
        if near:
            for k in range(13):
                x = (k-6)*.12
                if s>0 or abs(x)>.24:
                    beam(body,(x,y*1.085,.14),(x,y*1.085,.31+rng.uniform(-.01,.01)),.034,.115,tint=rng.uniform(.55,.98))
        for side in (False,True):
            num = (10 if side else 12) if near else 6
            for row in range(2 if near else 1):
                for i in range(num):
                    span = (1.38 if side else 1.64)/num
                    pos = (i+.5-num/2)*span
                    if s<0 and not side and abs(pos)<.21:
                        continue
                    center = (.81*s,pos) if side else (pos,.71*s)
                    dims = (.063,span*.58) if side else (span*.58,.063)
                    stone(body,(*center,.04+row*.076 if near else .08),(*dims,.047 if near else .09),6 if near else 4,3 if near else 2,rng.uniform(.48,.95))
    # Recessed planks over a full backing. Ironwork stands proud of the door.
    beam(body,(0,-.718,.025),(0,-.718,.754),.072,.453,tint=.18)
    for k in range(7):
        x = (k-3)*.059
        beam(body,(x,-.751,.035),(x,-.751,.726),.032,.057,tint=rng.uniform(.79,1.22))
    for z in (.17,.58):
        beam(body,(-.204,-.775,z),(.09,-.775,z),.022,.038,STONE,.06)
        if near:
            for x in (-.16,.055):
                stone(body,(x,-.79,z),(.012,.008,.012),6,3,.35)
    stone(body,(.149,-.793,.364),(.027,.026,.027),8,3,(.8,.45,.14))
    beam(body,(-.28,-.812,.03),(.28,-.812,.03),.195,.064,STONE,.83)
    for x,y in [(-.5,-.717),(.5,-.717),(.5,.717),(-.5,.717),(.823,0),(-.823,0)]:
        def rail(part,u,v,z,h,width,depth,tile=WOOD,tint=.61,offset=0):
            def point(k,l):
                return (x+k,y+offset*(1 if y>0 else -1),l) if y else (x+offset*(1 if x>0 else -1),k,l)
            # vertical beams have their wider cross axis along X
            if u==v and y:
                width,depth = depth,width
            beam(part,point(u,z),point(v,h),width,depth,tile,tint)
        rail(panes,-.115,.115,.511,.511,.035,.218,STONE,.09)
        for sign in (-1,1):
            u = sign*.121
            rail(body,u,u,.39,.64,.031,.059)
            rail(body,-.151,.151,.512+u,.512+u,.077,.037)
            if near:
                for k in (0,1):
                    u = sign*(.165+.047*k)
                    rail(body,u,u,.394,.63,.044,.035,WOOD,(.29,1.55,1.92))
                for z in (.43,.593):
                    rail(trim,sign*.14,sign*.24,z,z,.023,.024,offset=.022)
        rail(body,0,0,.4,.62,.015,.022,offset=.022)
        rail(body,-.115,.115,.51,.51,.022,.015,offset=.022)
    beam(trim,(-.29,-.75,.783),(.29,-.75,.783),.043,.049)
    thatch(roof)
    return dict(body=body,roof=roof,trim=trim,panes=panes)


def thatch(roof):
    for s in (-1,1):
        # Continuous backing, then overlapping sloped bundles. Each section
        # wanders along the ridge and has an independently cut lower lip.
        count = 7 if near else 2
        for j in range(-1,count):
            rings = []
            cuts = 24 if near else 8
            for i in range(cuts+1):
                x = (i/cuts-.5)*1.88
                a = 0 if j<0 else max(-.014,j/count-.048)
                b = .974 if j<0 else (j+1)/count+rng.uniform(-.012,.012)
                def point(t,dz):
                    return (x+.006*sin(16*t+i),s*.906*t,1.525-.804*t+.018*sin(4*x+1)+dz)
                h = -.046 if j<0 else rng.uniform(.034,.05)
                rings.append([point(a,h),point(b,h+.022),point(b,h-.072),point(a,h-.078)])
            roof.sweep(rings,STRAW,.46 if j<0 else .98,roof_uv=(max(0,j/count-.048),(j+1)/count))
        beam(roof,(-.956,.097*s,1.524),(.956,.097*s,1.524),.025,tint=.46)
        if near:
            for i in range(16):
                x = -.93+i*.116
                for d in (-1,1):
                    beam(roof,(x,.102*s,1.512 if d==1 else 1.614),(x+.115,.102*s,1.614 if d==1 else 1.512),.012,tint=.49)
            for i in range(64):
                x = rng.uniform(-.93,.93)
                beam(roof,(x,.85*s,.79),(x+rng.uniform(-.013,.013),s*rng.uniform(.90,.953),rng.uniform(.681,.741)),.009,tile=STRAW,tint=rng.uniform(.61,1.1))
    beam(roof,(-.95,0,1.559),(.95,0,1.559),.211,.137,STRAW,.84,True)
    beam(roof,(-.955,0,1.635),(.955,0,1.635),.036,tint=.42)
    # Mortar core with fired clay courses, corbelled rim and dark flue.
    beam(roof,(-.35,.265,1.05),(-.35,.265,1.763),.218,tile=STONE,tint=(.71,.34,.21))
    for j in range(9 if near else 2):
        z = 1.311+j*.054 if near else 1.693+j*.07
        d = .137 if z>1.68 else .115
        for s in (-1,1):
            for k in (-1,1):
                a,b = (-d+.002,.014*(-1)**j) if k<0 else (.014*(-1)**j+.004,d-.002)
                tint = (rng.uniform(.82,1.18),rng.uniform(.21,.32),.124)
                beam(roof,(-.35+a,.265+s*d,z),(-.35+b,.265+s*d,z),.045,.051,STONE,tint)
                beam(roof,(-.35+s*d,.265+a,z),(-.35+s*d,.265+b,z),.043,.051,STONE,tint)
    beam(roof,(-.35,.265,1.756),(-.35,.265,1.77),.173,tile=STONE,tint=.035)


def fire():
    base,flame = Part(),Part()
    stone(base,(0,0,.012),(.274,.274,.028),16,3,.104)
    for i in range(12):
        a = i*tau/12+rng.uniform(-.038,.038)
        k = rng.uniform(.065,.082)
        stone(base,(.285*cos(a),.285*sin(a),k*.56),(k,k,k*.89),10 if near else 5,5 if near else 3,rng.uniform(.54,1),a)
    for i in range(6):
        a = i*tau/6+.25
        u = V((cos(a),sin(a),0))
        v = V((-sin(a),cos(a),0))
        normal = u*.52+V((0,0,.854))
        rings = []
        n = 9 if near else 6
        for j in range(5 if near else 2):
            t = j/(4 if near else 1)
            center = (.254-.28*t)*u+V((0,0,.05+.16*t))
            rings.append([center+(v*cos(tau*k/n)+normal*sin(tau*k/n))*rng.uniform(.029,.039) for k in range(n)])
        base.sweep(rings,WOOD,lambda j: .84*(1-j/len(rings))**2+.036,True)
    for i in range(64 if near else 5):
        a,r = rng.random()*tau,rng.uniform(.03,.218)
        stone(base,(r*cos(a),r*sin(a),.041),(.022,.018,.014),5,2,rng.uniform(.06,.35))
    for i in range(31 if near else 6):
        a,r = rng.random()*tau,rng.uniform(.02,.16)
        stone(flame,(r*cos(a),r*sin(a),.059),(.017,.014,.018),5,2,(.96,.059,.006))
    for i in range(12 if near else 5):
        a,r = rng.random()*tau,rng.uniform(.01,.09)
        h = (.46-r)*rng.uniform(.62,1.06)
        n,m = (8,9) if near else (5,5)
        rings = []
        for j in range(m):
            t = j/(m-1)
            rad = .052*sin(pi*(.12+.875*t))*(1-.42*t)
            x = cos(a)*r*(1-.58*t)+.045*t*sin(5*t+a)
            y = sin(a)*r*(1-.58*t)+.041*t*cos(4.3*t+a)
            rings.append([(x+rad*cos(k*tau/n),y+rad*sin(k*tau/n),.065+t*h) for k in range(n)])
        flame.sweep(rings,LIME,lambda j:(1,.52-.43*j/(m-1),.013),True)
    return dict(body=base,flame=flame)


bake(out)
foliage(out)
manifest = dict(foliage='foliage.png',sheets=['colour.png','normal.png','orm.png'],models={})
recipes = {'house':cottage,'fire':fire}
for species in ('oak','pine','bush','fruit_tree','rock','outcrop','ore_vein'):
    variants = 3 if species in ('oak','pine','bush') else 1
    for i in range(variants):
        key = species+str(i) if variants>1 else species
        recipes[key] = lambda s=species,v=i: grove.make(sys.modules[__name__],s,v)
recipes['villager'] = lambda: folk.make(sys.modules[__name__])
for name in settlement.sizes:
    recipes[name] = lambda s=name: settlement.build(sys.modules[__name__],s)
for species in pasture.animals:
    recipes[species] = lambda s=species: pasture.animal(sys.modules[__name__],s)
recipes['supplies'] = lambda: pasture.supplies(sys.modules[__name__])
recipes['wares'] = lambda: pasture.wares(sys.modules[__name__])
for kind,make in recipes.items():
    levels = manifest['models'][kind] = {}
    if kind in settlement.sizes:
        levels['size'] = settlement.sizes[kind]
    for near in (False,True):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        rng = Random(8 if kind=='house' else 5)
        level = 'near' if near else 'far'
        parts = make()
        counts = {name:part.finish(name) for name,part in parts.items()}
        file = out/f'{kind}-{level}.glb'
        bpy.ops.export_scene.gltf(filepath=str(file),export_format='GLB',export_materials='NONE',
                                  export_vertex_color='ACTIVE',export_active_vertex_color_when_no_material=True)
        levels[level] = dict(file=file.name,bytes=file.stat().st_size,triangles=sum(counts.values()),parts=counts)
        print(kind,level,levels[level])
(out/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n',encoding='utf8')
