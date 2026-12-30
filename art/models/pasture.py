# Longitudinal lofts. Dimensions in tiles, +X faces forward.
from math import sin, cos, tau, pi

# Half length, girth, chest radius, hip, head centre and radius, coat
cream = (1,.96,.86)
ink = (.028,.024,.025)
umber = (.27,.16,.10)
rose = (.85,.34,.31)
gold = (1,.56,.055)
animals = {
    'wolf': (.23,.094,.10,.17,.30,.33,.087,(.29,.30,.34)),
    'deer': (.21,.09,.10,.28,.266,.63,.068,(.68,.33,.12)),
    'cow': (.30,.15,.16,.22,.39,.46,.11,(.43,.165,.074)),
    'sheep': (.23,.155,.15,.13,.245,.31,.082,cream),
    'goat': (.18,.094,.092,.18,.235,.391,.075,(.83,.78,.7)),
    'pig': (.23,.145,.134,.10,.238,.25,.108,(1,.57,.49)),
    'chicken': (.105,.07,.081,.07,.09,.23,.048,cream),
}


def loft(k,p,rows,c,n=None,vertical=False,tile=None):
    n = n or (12 if k.near else 6)
    rings = []
    for x,y,z,w,h in rows:
        ring = []
        for i in range(n):
            a = tau*i/n
            ring.append((x+w*cos(a),y+h*sin(a),z) if vertical else (x,y+w*cos(a),z+h*sin(a)))
        rings.append(ring)
    p.sweep(rings,k.LIME if tile is None else tile,c,True)


def oval(k,p,x,y,z,l,w,h,c):
    loft(k,p,[(x+l*sin(a),y,z,w*cos(a),h*cos(a)) for a in (-1.43,-.82,0,.82,1.43)],c,8 if k.near else 4)


def animal(k,s):
    p = k.Part()
    parts = dict(body=p)
    l,w,r,hip,x,z,h,coat = animals[s]
    bird = s=='chicken'
    face = (.12,.09,.08) if s=='sheep' else coat
    centre = hip+r*.88
    def fur(i):
        if s=='cow' and i in (3,4): return cream
        if i==7: return face
        return coat
    # Rump, flank, shoulder, throat and poll share one surface.
    rows = [(-1,.12,.09),(-.91,.06,.64),(-.66,0,.98),(-.42,-.02,1),
            (.04,-.04,.954),(.53,.04,1),(.78,.22,.83)]
    loft(k,p,[(a*l,0,centre+b*r,w*d,r*d) for a,b,d in rows]+
         [(x-.26*h,0,z,.68*h,.78*h)],fur,16 if k.near else 7)
    if s in ('deer','goat','chicken'):
        loft(k,p,[(l*.56,0,centre,.88*w,r),(l*.91,0,(z+centre)*.5,.78*h,.78*h),
                  (x-.22*h,0,z,.62*h,.62*h)],coat,vertical=True)
    snout = {'wolf':1.96,'deer':1.88,'cow':1.58,'pig':1.37,'chicken':1.78}.get(s,1.35)
    nose = gold if bird else rose if s in ('pig','cow') else ink
    tip = .045 if bird else .46 if s in ('pig','cow') else .26
    loft(k,p,[(x+a*h,0,z+b*h,h*d,h*d) for a,b,d in
              [(-1,0,.14),(-.75,.05,.68),(-.25,.03,.97),(.32,0,.89),(.73,-.16,.64),
               (snout-.26,-.32,tip+.13),(snout-.2,-.32,tip+.09),(snout,-.33,tip)]],
         lambda j:nose if j>=(5 if bird else 6) else face)
    for sign in (-1,1):
        oval(k,p,x+.5*h,sign*.731*h,z+.17*h,.143*h,.095*h,.16*h,ink)
        if k.near:
            oval(k,p,x+.55*h,sign*.811*h,z+.23*h,.039*h,.026*h,.04*h,cream)
            if nose==rose:
                oval(k,p,x+snout*h,sign*.21*h,z-.32*h,.032*h,.074*h,.12*h,umber)
        if bird:
            oval(k,p,-.014,sign*.056,.153,.077,.025,.05,(.87,.72,.56))
            continue
        upright = s in ('wolf','deer','pig')
        loft(k,p,[(x-.3*h,sign*.45*h,z+.43*h,.31*h,.22*h),
                  (x-.41*h,sign*.86*h,z+.98*h,.38*h,.24*h),
                  (x-.62*h,sign*(1.17 if upright else 1.62)*h,z+(1.69 if upright else .58)*h,.056*h,.057*h)],
             lambda i: face if i<2 else umber,7 if k.near else 4,True)
        if s in ('cow','goat','deer'):
            horn = umber if s=='goat' else cream
            loft(k,p,[(x-.22*h,sign*.54*h,z+.62*h,.24*h,.21*h),
                      (x-.39*h,sign*.95*h,z+1.33*h,.155*h,.15*h),
                      (x+(.02 if s=='cow' else -1.2)*h,sign*1.27*h,z+(2.98 if s=='deer' else 1.99)*h,.03*h,.03*h)],horn,6,True)
            if s=='deer':
                for a in (1.45,2.12):
                    loft(k,p,[(x-(.39+.49*(a-1.33))*h,sign*(.95+.19*(a-1.33))*h,z+a*h,.008,.008),
                              (x+.26*h,sign*1.28*h,z+(a+.98)*h,.0015,.0015)],cream,5,True)
    if bird:
        for i in range(3): oval(k,p,.066+i*.021,0,.274,.015,.012,.024-i*.003,(.95,.045,.026))
        oval(k,p,.125,0,.197,.013,.012,.022,(.84,.04,.025))
    if s=='goat':
        loft(k,p,[(x+.61*h,0,z-.49*h,.03,.03),(x+.81*h,0,z-1.94*h,.004,.005)],umber,6,True)
    if s=='sheep' and k.near:
        for i in range(7):
            for j in range(5):
                a = .61*i-.22
                oval(k,p,(j-2)*.073,cos(a)*.103,centre+.104*sin(a),.073,.064,.064,cream)
    tail = {'chicken':.085,'goat':.09,'wolf':-.12,'cow':-.27,'pig':.07}.get(s,.03)
    loft(k,p,[(-.78*l,0,centre+.45*r,.29*w,.33*r),(-1.12*l,0,centre+.47*r+.32*tail,(.46 if s=='wolf' else .26)*w,.39*r),
              ((-1.84 if s=='wolf' else -1.32)*l,0,centre+.4*r+tail,.09*w,.14*r)],cream if s=='deer' else coat,6)
    if s=='cow':
        oval(k,p,-1.31*l,0,centre+.4*r+tail,.026,.026,.054,umber)
    for front in ([0] if bird else [-1,1]):
        for sign in (-1,1):
            leg = k.Part()
            parts['foot'+str(len(parts))] = leg
            leg.origin = (front*l*.637,sign*w*.55,hip)
            a = .009 if bird else min(.045,w*.34)
            bend = .48 if front>0 else -.54
            sections = [(0,.48,1.23),(0,.03,1), (bend,-.42,.69),(-.21,-.75,.55),
                        (0,-.82,.68),(.28,-.87,.81),(.37,-1,.84)]
            loft(k,leg,[(dx*a,0,dz*hip,a*d,a*d*.85) for dx,dz,d in sections],
                 lambda i: gold if bird else ink if i>=5 or s=='sheep' else coat,9 if k.near else 5,True)
            if bird:
                for dy in (-.018,.018): k.beam(leg,(0,0,-.064),(.036,dy,-.066),.008,tile=k.LIME,tint=gold)
    return parts


def wares(k):
    parts = {n:k.Part() for n in 'cart grave sack jug logs stones hide soil ridge shoots ripe stake wall'.split()}
    def timber(p,a,b,width,depth=None,tint=.82):
        k.beam(p,a,b,width,depth,tint=tint,hewn=k.near)
    p = parts['cart']
    timber(p,(-.25,0,.144),(.25,0,.144),.34,.042)
    timber(p,(-.045,-.25,.14),(-.045,.25,.14),.044)
    for s in (-1,1):
        timber(p,(.13,.13*s,.132),(.65,.15*s,.188),.032)
        for j in range(3 if k.near else 1):
            z = .19+j*.05 if k.near else .235
            depth = .046 if k.near else .15
            timber(p,(-.25,s*.167,z),(.25,s*.167,z),.021,depth,.87-j*.09)
            timber(p,(s*.232,-.16,z),(s*.232,.16,z),.021,depth,.78)
        if k.near:
            for x in (-.19,.19): timber(p,(x,s*.183,.13),(x,s*.183,.321),.028)
        y = .213*s
        n = 20 if k.near else 9
        for i in range(n):
            def rim(a): return (-.045+.131*cos(a),y,.14+.131*sin(a))
            k.beam(p,rim(tau*i/n),rim(tau*(i+1)/n),.029,.024,tint=.32)
        for i in range(4 if k.near else 2): k.beam(p,rim(i*pi/4),rim(pi+i*pi/4),.017)
        oval(k,p,-.045,y,.14,.035,.043,.035,umber)
    p = parts['grave']
    k.stone(p,(0,-.055,.024),(.19,.286,.063),10,4,(.64,.44,.25))
    loft(k,p,[(0,.18,z,a,b) for z,a,b in [(0,.15,.073),(.07,.134,.056),(.276,.126,.046),
         (.335,.096,.04),(.37,.044,.034)]],1,10,True,k.STONE)
    if k.near:
        for i in range(13):
            a = tau*i/13
            k.stone(p,(.176*cos(a),-.055+.268*sin(a),.028),(.043,.05,.036),6,3,.75)
    for name,profile,col in [
        ('sack',[(0,.071),(.043,.094),(.121,.075),(.153,.024),(.18,.046)],(.96,.68,.28)),
        ('jug',[(0,.057),(.075,.083),(.139,.045),(.148,.032),(.176,.032),(.183,.042)],(.27,.6,.82))]:
        p = parts[name]
        loft(k,p,[(.009*sin(z*38),0,z,a,a*.91) for z,a in profile],col,9 if k.near else 5,True)
        if k.near:
            loft(k,p,[(0,0,.146,.036,.035),(0,0,.157,.038,.036)],umber,9,True)
            if name=='jug': oval(k,p,.002,0,.183,.032,.032,.004,ink)
    for i in range(3):
        y,z = [(-.041,.038),(.041,.038),(0,.101)][i]
        loft(k,parts['logs'],[(-.112,y,z,.04,.04),(.1+i*.008,y,z,.039,.038)],.85,7 if k.near else 4,tile=k.WOOD)
        k.stone(parts['stones'],(0,y,z),(.095,.064,.052),7 if k.near else 4,3 if k.near else 2,.92)
    oval(k,parts['hide'],0,0,.085,.23,.134,.094,(.46,.12,.07))
    timber(parts['stake'],(0,0,0),(.01,0,.71),.057)
    oval(k,parts['stake'],.01,0,.698,.045,.045,.046,(.95,.15,.045))
    for i in range(5 if k.near else 1):
        timber(parts['wall'],(-.5,0,(i+.5)/5 if k.near else .5),(.5,0,(i+.5)/5 if k.near else .5),.065,.192 if k.near else 1,.96-i*.08)
    k.beam(parts['soil'],(-.476,0,.023),(.476,0,.023),.95,.046,tile=k.STONE,tint=(.42,.24,.125))
    loft(k,parts['ridge'],[(x,0,.045,w,w*.72) for x,w in [(-.46,.026),(-.39,.09),(.34,.084),(.46,.027)]],
         (.56,.34,.19),7,False,k.STONE)
    for i in range(16):
        x = (i%4-1.5)*.22+k.rng.uniform(-.036,.036)
        y = .32-i//4*.215
        h = k.rng.uniform(.27,.38)
        for name,c in [('ripe',gold),('shoots',(.38,.74,.106))]:
            p = parts[name]
            for d in ([-1,1,0] if k.near else [0]):
                loft(k,p,[(x,y,0,.012,.009),(x+d*.022,y,h*.51,.023,.01),
                          (x+d*.091+.02,y+d*.043,h*(1-.36*abs(d)),.003,.002)],c,4 if k.near else 3,True)
            if name=='ripe' and k.near:
                loft(k,p,[(x+.012,y,h-.08,.011,.013),(x+.024,y,h-.021,.026,.024),
                          (x+.036,y,h+.05,.003,.003)],(1,.78,.19),5,True)
    return parts
