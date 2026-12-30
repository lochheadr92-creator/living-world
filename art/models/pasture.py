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
    if k.near and not bird:
        # Rounded muscles stay rooted under the coat as the lower leg swings.
        for side in (-1,1):
            for end in (-1,1):
                a = l*(.31 if end<0 else .25)
                oval(k,p,end*l*.61,side*w*.53,centre-.21*r,a,.45*w,.81*r,coat)
            if s=='deer':
                for j in range(5):
                    oval(k,p,l*(j*.19-.69),side*w*.909,centre+r*(.28+.12*(j%2)),.011,.009,.009,cream)
            if s=='wolf':
                for j in range(3):
                    loft(k,p,[(.192,side*.055,.314-j*.025,.028,.033),
                              (.153,side*.076,.296-j*.025,.025,.027),
                              (.122,side*.083,.267-j*.025,.003,.003)],(.43,.43,.44),6)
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
            # A soft socket, warm iris and a pin of reflected sky.
            oval(k,p,x+.47*h,sign*.713*h,z+.188*h,.21*h,.072*h,.21*h,tuple(.61*t for t in face))
            oval(k,p,x+.5*h,sign*.795*h,z+.129*h,.096*h,.032*h,.082*h,(.15,.066,.018))
            oval(k,p,x+.55*h,sign*.811*h,z+.23*h,.039*h,.026*h,.04*h,cream)
            if nose==rose:
                oval(k,p,x+snout*h,sign*.21*h,z-.32*h,.032*h,.074*h,.12*h,umber)
        if bird:
            oval(k,p,-.014,sign*.056,.153,.077,.025,.05,(.87,.72,.56))
            if k.near:
                for j in range(4):
                    oval(k,p,-.046+.013*j,sign*(.065+j*.004),.132+.01*j,.057-.006*j,.014,.016,
                         (.97,.8-.042*j,.54-.034*j))
                for j in range(2):
                    loft(k,p,[(-.064,sign*.027,.16,.022,.027),(-.123,sign*.036,.20,.018,.029),
                              (-.159,sign*.043,.25-j*.032,.003,.004)],(.78,.58,.38),6)
            continue
        upright = s in ('wolf','deer','pig')
        loft(k,p,[(x-.3*h,sign*.45*h,z+.43*h,.31*h,.22*h),
                  (x-.41*h,sign*.86*h,z+.98*h,.38*h,.24*h),
                  (x-.62*h,sign*(1.17 if upright else 1.62)*h,z+(1.69 if upright else .58)*h,.056*h,.057*h)],
             lambda i: face if i<2 else umber,7 if k.near else 4,True)
        if k.near and upright:
            loft(k,p,[(x-.14*h,sign*.64*h,z+.69*h,.085*h,.096*h),
                      (x-.075*h,sign*.87*h,z+1.03*h,.068*h,.152*h),
                      (x-.43*h,sign*1.08*h,z+1.44*h,.02*h,.018*h)],(.67,.277,.193),6,True)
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
        for i in range(6):
            for j in range(5):
                a = .68*i-.15+k.rng.uniform(-.16,.16)
                size = k.rng.uniform(.055,.079)
                offset = .012*sin(i*4)+k.rng.uniform(-.013,.013)
                oval(k,p,(j-2)*.073+offset,cos(a)*.103,centre+.103*sin(a),
                     size*1.14,size,size*.94,(1,k.rng.uniform(.9,.99),.82))
        for j in (-1,0,1):
            oval(k,p,.205,.042*j,.369-.014*abs(j),.04,.034,.038,cream)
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
            sections = [(0,.38,1.05),(0,.12,1.36), (bend,-.42,.73),(-.21,-.75,.55),
                        (0,-.82,.68),(.28,-.87,.81),(.37,-1,.84)]
            loft(k,leg,[(dx*a,0,dz*hip,a*d,a*d*.85) for dx,dz,d in sections],
                 lambda i: gold if bird else ink if i>=5 or s=='sheep' else coat,9 if k.near else 5,True)
            if bird:
                for dy in (-.018,.018): k.beam(leg,(0,0,-.064),(.036,dy,-.066),.008,tile=k.LIME,tint=gold)
    return parts


def wares(k):
    parts = {n:k.Part() for n in 'cart grave sack jug logs stones hide soil ridge shoots ripe stake wall'.split()}
    def timber(p,a,b,width,depth=None,tint=.82):
        k.beam(p,a,b,width,depth,tint=tint,hewn=k.near and p is not parts["cart"])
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
    # Bow each leaf around its own axis. Keep roots in furrows, vary tips within the plot.
    cols = 5 if k.near else 4
    for i in range(cols*4):
        x = (i%cols-(cols-1)/2)*.8/cols+k.rng.uniform(-.035,.035)
        y = .32-i//cols*.215+k.rng.uniform(-.045,.045)
        h = k.rng.uniform(.24,.394)
        tilt = k.rng.uniform(-.045,.045)
        angle = k.rng.random()*tau
        for name,c in [('ripe',gold),('shoots',(.38,.74,.106))]:
            p = parts[name]
            loft(k,p,[(x,y,0,.014,.013),(x+tilt*.26,y,h*.66,.015,.014),
                      (x+tilt,y,h,.006,.006)],c,3,True)
            if not k.near: continue
            for d in [angle,angle+2.52]:
                reach = k.rng.uniform(.07,.113)
                dx,dy = reach*cos(d),reach*sin(d)
                rings = []
                for t,width in [(0,.01),(.36,.027),(.72,.019),(1,.001)]:
                    rings.append([(x+dx*t*t-sin(d)*width*u,y+dy*t*t+cos(d)*width*u,
                                   h*(.07+1.45*t-.97*t*t)+v*width*.27) for u,v in [(-1,0),(0,1),(1,0)]])
                p.sweep(rings,k.LIME,lambda j:tuple(q*(.48+.17*j) for q in c),True)
            if name=='ripe':
                loft(k,p,[(x+tilt*.77,y,h-.059,.008,.01),(x+tilt,y,h,.025,.022),
                          (x+tilt*1.41,y,h+.055,.002,.002)],(1,.82,.24),4,True)
    return parts


def supplies(k):
    # One node per kind, placed independently in carts, work sites and on the ground.
    parts = {n:k.Part() for n in 'planks bricks iron charcoal ore clay eggs bread berries fruit fish cheese milk beer flour hay wool cloth tool basket frame course'.split()}
    n = 10 if k.near else 5
    def stack(name,color,tile):
        for j in range(3):
            a = .007*sin(3+j)
            k.beam(parts[name],(-.106,a,.023+j*.044),(.106,-a,.023+j*.044),.134,.042,tile,color,k.near)
    stack('planks',1,k.WOOD)
    stack('iron',(.34,.41,.53),k.STONE)
    stack('cloth',(.25,.46,.68),k.LIME)
    for j in range(5):
        x,y,z = [(-.049,-.035,.026),(.049,-.035,.026),(-.049,.035,.026),(.049,.035,.026),(0,0,.076)][j]
        k.beam(parts['bricks'],(x-.046,y,z),(x+.046,y,z),.066,.049,k.STONE,(1,.31,.144),k.near)
        for name,c in [('ore',(.58,.31,.17)),('charcoal',(.066,.062,.069)),('clay',(.91,.49,.29))]:
            k.stone(parts[name],(x,y,z+.01),(.05,.048,.048),7 if k.near else 4,3 if k.near else 2,c)
        oval(k,parts['wool'],x,y,z+.021,.061,.049,.059,cream)
    for name,c in [('basket',None),('eggs',cream),('fruit',(.9,.091,.022)),('berries',(.44,.035,.125))]:
        p = parts[name]
        loft(k,p,[(0,0,z,r,r*.82) for z,r in [(0,.064),(.069,.097),(.084,.097),(.084,.083),(.035,.061)]],
             .9,n,True,k.STRAW)
        if c:
            for j in range(9 if k.near and name=='berries' else 5 if k.near else 3):
                a = j*2.4
                r = .026 if name=='berries' else .036
                oval(k,p,.052*cos(a),.04*sin(a),.087+.008*j,r,r,r*(1.33 if name=='eggs' else 1),c)
        if k.near:
            for j in range(12):
                a = tau*j/12
                k.beam(p,(.066*cos(a),.053*sin(a),0),(.097*cos(a),.08*sin(a),.083),.008,tint=.61)
    oval(k,parts['bread'],0,0,.059,.115,.076,.062,(1,.48,.104))
    if k.near:
        for i in (-1,0,1):
            oval(k,parts['bread'],.041*i,0,.118-.005*abs(i),.008,.042,.005,(1,.81,.4))
    oval(k,parts['fish'],.014,0,.044,.088,.055,.047,(.32,.56,.65))
    loft(k,parts['fish'],[(-.117,0,.03,.059,.014),(-.061,0,.037,.017,.018)],(.17,.32,.4),5)
    if k.near:
        oval(k,parts['fish'],.073,0,.078,.008,.008,.007,ink)
    for name,c,profile in [
        ('cheese',gold,[(0,.087),(.013,.098),(.076,.097),(.084,.091)]),
        ('beer',(.69,.37,.11),[(0,.065),(.083,.079),(.16,.066)]),
        ('milk',cream,[(0,.062),(.11,.075),(.136,.04),(.173,.039)]),
        ('flour',(.93,.84,.64),[(0,.073),(.064,.091),(.137,.06),(.148,.022),(.17,.036)])]:
        p = parts[name]
        loft(k,p,[(0,0,z,r,r) for z,r in profile],c,n,True)
        if k.near and name!='cheese':
            for z,r in ([(.03,.074),(.132,.075)] if name=='beer' else [(.136,.046 if name=='milk' else .063)]):
                loft(k,p,[(0,0,z,r,r),(0,0,z+.014,r,r)],umber,n,True)
    k.beam(parts['hay'],(-.103,0,.055),(.103,0,.055),.147,.11,k.STRAW,1,k.near)
    for x in (-.05,.05):
        k.beam(parts['hay'],(x,-.076,.055),(x,.076,.055),.014,.114,tint=.51)
    k.beam(parts['tool'],(-.109,0,.018),(.099,0,.047),.028,hewn=k.near)
    k.beam(parts['tool'],(.061,-.07,.039),(.061,.07,.039),.071,.067,k.STONE,.6,k.near)
    # A quarter course is one draw even when it contains six individual fieldstones.
    segments = 6 if k.near else 4
    for j in range(segments):
        a = (j+.5)*pi/(2*segments)
        k.stone(parts['course'],(.36*cos(a),.36*sin(a),.052),(.063,.371/segments,.061),
                7 if k.near else 4,3 if k.near else 2,k.rng.uniform(.69,.96),a)
    k.beam(parts['frame'],(-.5,0,0),(.5,0,0),.046,.052,hewn=k.near)
    return parts
