"""Vegetation and mineral components. Values in tile units before id variation."""
from math import sin,cos,tau
from mathutils import Vector as V


def make(kit,kind,variant):
    rng,near = kit.rng,kit.near
    body = kit.Part()
    if kind in ('rock','outcrop','ore_vein'):
        ore = kind=='ore_vein'
        for i in range(3 if kind=='rock' else 6):
            a=i*2.4
            r=0 if i==0 else .24
            size=(.31 if i==0 else rng.uniform(.105,.19))
            if kind!='rock' and i in (1,3): size=.204
            kit.stone(body,(r*cos(a),r*sin(a),size*.44),(size,size*.87,size*(1.45 if ore else 1.2 if kind=='outcrop' else .84)),
                      11 if near else 6,6 if near else 3,rng.uniform(.55,1.05),a)
        if ore:
            for i in range(9 if near else 3):
                a=i*2.4
                kit.stone(body,(.22*cos(a),.22*sin(a),rng.uniform(.34,.46)),(.067,.052,.08),
                          6 if near else 4,3 if near else 2,(1.7,.54,.15),a)
        return dict(body=body)

    leaf = kit.Part()
    pine,bush = kind=='pine',kind=='bush'
    def twig(a,b,r):
        a,b=V(a),V(b)
        d=(b-a).normalized()
        side=d.orthogonal().normalized()
        up=d.cross(side)
        n=6 if near else 4
        body.sweep([[c+r*k*(side*cos(tau*i/n)+up*sin(tau*i/n)) for i in range(n)]
                    for c,k in ((a,1),(b,.53))],kit.WOOD,rng.uniform(.46,.91),True)

    def spray(base,end,width,roll):
        base,end=V(base),V(end)
        d=(end-base).normalized()
        u=d.orthogonal().normalized()
        right=(u*cos(roll)+d.cross(u)*sin(roll))*width
        first=len(leaf.points)
        leaf.points.extend([base-right,base+right,end+right,end-right])
        leaf.faces.append([first+i for i in range(4)])
        shade=rng.uniform(.74,1.0)
        for x,y in [(0,0),(1,0),(1,1),(0,1)]:
            leaf.corners.append((((int(pine)+.015+.97*x)*.5,.01+.98*y),(shade*(.69+.31*y),)*3+(1,),False))

    lean=(variant-1)*.042
    if not bush:
        height=1.25 if pine else .72
        n=10 if near else 6
        body.sweep([[(lean*t+r*cos(tau*i/n),.024*sin(5*t)+r*sin(tau*i/n),height*t)
                     for i in range(n)] for t,r in [(0,.107),(.13,.064),(.46,.05),(.75,.035),(1,.012)]],kit.WOOD,.74,True)
        if near:
            for i in range(6):
                twig((0,0,.15),(.18*cos(i),.18*sin(i),.01),.035)
    if pine:
        for j in range(10 if near else 7):
            t=j/(10 if near else 7)
            for i in range(7 if near else 5):
                a=i*2.4+j*1.6
                r=(.36-.31*t)*rng.uniform(.75,1.07)*(1+.085*(variant-1))
                c=V((lean*t,0,.245+t*.98))
                end=c+V((r*cos(a),r*sin(a),.13*t-.14+.052*sin(j+variant)))
                if near and not i%2: twig(c,end,.014)
                for k in range(4 if near else 3):
                    spray(c,end+V((.028*cos(k+a),.028*sin(k+a),.037*k)),.16*(1-.58*t),k*1.23+a)
        for i in range(5):spray((lean,0,1.02),(lean,0,1.34),.081,i*.68)
    else:
        n=(13 if near else 6) if bush else (14 if near else 9)
        for i in range(n):
            a=i*2.4+.57*variant
            f=i/n
            r=(.222 if bush else .264)*(1-f**2)*rng.uniform(.78,1.07)
            start=V((0,0,.015)) if bush else V((lean*.6,0,.29+.36*f))
            tip=V((r*cos(a)+lean,r*sin(a),(.13+.189*f if bush else .55+(.35+.06*variant)*f+.048*sin(a))))
            elbow=start.lerp(tip,.55)+V((.028*sin(a),.025*cos(a),.035))
            twig(start,elbow,.012 if bush else .034)
            twig(elbow,tip,.009 if bush else .021)
            count = (15 if near else 6) if bush else (23 if near else 9 if kind=='fruit_tree' else 10)
            for j in range(count):
                angle=j*2.4+a
                d=V((cos(angle),sin(angle),rng.uniform(-.66,1.5))).normalized()
                scale=(.133 if bush else .185)*rng.uniform(.84,1.12)
                spray(tip-d*.043,tip+d*scale,scale*.58,rng.uniform(0,tau))
    parts = dict(body=body,leaves=leaf)
    if bush or kind=='fruit_tree':
        # One fruit is reused for every visible unit of stock. Its origin is the centre.
        fruit = parts['fruit'] = kit.Part()
        if near:
            fruit.sweep([[(r*cos(i*tau/6),r*sin(i*tau/6),z) for i in range(6)]
                         for z,r in [(-.47,.18),(-.2,.47),(.17,.5),(.46,.2)]],kit.LIME,1,True)
        else:
            fruit.points=[(.5,0,0),(0,.5,0),(-.5,0,0),(0,-.5,0),(0,0,.5),(0,0,-.5)]
            for pole in (4,5):
                for i in range(4):
                    fruit.faces.append([i,(i+1)%4,pole])
                    for u,v in ((.65,.6),(.85,.6),(.75,.9)):
                        fruit.corners.append(((u,v),(1,1,1,1),True))
    return parts
