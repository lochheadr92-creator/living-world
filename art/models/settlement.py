"""Door on -Y. The asset test checks the design dimensions against BUILD_DEF."""
from math import sin, cos, tau, pi
from mathutils import Vector as V

sizes = dict.fromkeys('hut storehouse granary quarry kiln smithy bakery brewery mill mine food_rack well'.split(),(2,2))
sizes.update(lean_to=(1,1),chicken_cage=(1,1),cellar=(2,1),timber_yard=(3,2),barn=(3,2),hall=(3,3),paddock=(3,3))


def build(k,kind):
    w,d=sizes[kind]
    near,rng=k.near,k.rng
    beam,stone=k.beam,k.stone
    straw,wood,rock,lime=k.STRAW,k.WOOD,k.STONE,k.LIME
    brick=(1.08,.39,.22)
    iron=(.13,.135,.15)
    body,roof,trim,panes,hung=[k.Part() for _ in range(5)]

    def pole(a,b,r=.04,tint=.74,part=body,tile=wood):
        a,b=V(a),V(b)
        axis=(b-a).normalized()
        right=axis.orthogonal().normalized()
        up=axis.cross(right)
        n=9 if near else 5
        part.sweep([[a.lerp(b,t)+r*(right*cos(i*tau/n)+up*sin(i*tau/n))*rng.uniform(.94,1.06)
                     for i in range(n)] for t in (0,1)],tile,tint,True)

    def turned(part,x,y,profile,tile,tint,ratio=1,n=16):
        if not near: n=min(n,8)
        part.sweep([[(x+r*cos(i*tau/n),y+r*ratio*sin(i*tau/n),z) for i in range(n)]
                    for z,r in profile],tile,tint,True)

    def course(part,x,y,z,r,height,n,tint=1):
        for i in range(n):
            a=tau*i/n+z*3
            def point(b):
                return x+r*cos(b),y+r*sin(b),z+rng.uniform(-.006,.006)
            col=tint if tint!=1 else rng.uniform(.52,1.05)
            beam(part,point(a),point(a+tau/n),.146,height,rock,col,True)

    def door(x,y,h,width=.42):
        beam(body,(x,y,.01),(x,y,h),.086,width,wood,.16)
        n=7 if near else 3
        for i in range(n):
            u=x+width*((i+.5)/n-.5)
            beam(body,(u,y-.045,.035),(u,y-.045,h-.02),.028,width/n-.005,wood,rng.uniform(.57,1.04))
        for s in (-1,1):
            u=x+s*width*.55
            beam(body,(u,y-.024,0),(u,y-.024,h+.035),.095,.068,wood,.53,True)
            z=h*(.5+s*.29)
            beam(body,(x-width*.48,y-.065,z),(x+width*.14,y-.065,z),.022,.035,rock,iron)
        beam(trim,(x-width*.69,y-.032,h),(x+width*.69,y-.032,h),.1,.062)
        if near:
            stone(body,(x+width*.31,y-.082,h*.47),(.026,.022,.026),7,4,(1,.55,.16))

    def window(x,y,h):
        sign=1 if y>0 else -1
        beam(panes,(x-.13,y,h),(x+.13,y,h),.046,.222,rock,.07)
        for i in (-1,0,1):
            u=x+i*.138
            beam(body,(u,y+.027*sign,h-.118),(u,y+.027*sign,h+.118),.045,.022 if not i else .04)
            if i:
                beam(body,(x-.16,y,h+.12*i),(x+.16,y,h+.12*i),.095,.033)
                if near:
                    beam(body,(x+.21*i,y,h-.115),(x+.21*i,y,h+.115),.045,.09,wood,(.43,.88,.69),True)

    def gable(x,y,W,D,h,rise,tile=straw,tint=.93,closed=True):
        # Lay overlapping courses on a solid backing, varying the rake and exposed lip.
        for s in (-1,1):
            if closed:
                u=x+s*W*.42
                roof.sweep([[(a,y-D*.415,h-.05),(a,y+D*.415,h-.05),(a,y,h+rise)]
                            for a in (u-.035,u+.035)],wood,.77)
                beam(roof,(u+s*.04,y,h-.04),(u+s*.04,y,h+rise),.078)
            count=6 if near else 2
            for row in range(-1,count):
                rings=[]
                cuts=17 if near else 4
                for i in range(cuts+1):
                    u=W*(i/cuts-.5)
                    def point(t,offset):
                        return x+u+.005*sin(i+4*t),y+s*D*.5*t,h+rise-(rise+.059)*t+.015*sin(5*u+1)+offset
                    a=0 if row<0 else max(0,row/count-.046)
                    b=.97 if row<0 else (row+1)/count+rng.uniform(-.015,.015)
                    z=-.042 if row<0 else rng.uniform(.024,.047)
                    rings.append([point(a,z),point(b,z+.018),point(b,z-.049),point(a,z-.063)])
                roof.sweep(rings,tile,.42 if row<0 else tint,roof_uv=(max(0,row/count),(row+1)/count))
            for side in (-1,1):
                u=x+side*W*.46
                beam(roof,(u,y,h+rise-.04),(u,y+s*D*.49,h-.108),.062,hewn=True)
            if near and tile==straw:
                for i in range(40):
                    u=x+rng.uniform(-.48,.48)*W
                    beam(roof,(u,y+s*D*.462,h+.035),(u+.008,y+s*D*.506,h-rng.uniform(.06,.14)),.012,tile=straw)
        beam(roof,(x-W*.5,y,h+rise+.04),(x+W*.5,y,h+rise+.04),.17,.114,tile,tint,True)
        pole((x-W*.51,y,h+rise+.112),(x+W*.51,y,h+rise+.112),.022,.45,roof)

    def frame(x,W,D,h,rise,tile,tint,wall=True):
        a,b=W*.42,D*.40
        beam(body,(x-a,0,.02),(x+a,0,.02),2*b,.04)
        plaster=kind in ('hall','bakery')
        for s in (-1,1):
            v=s*b
            u=x+s*a
            for j in (-1,1):
                beam(body,(u,j*b,0),(u+.009,j*b,h),.107,hewn=True)
                beam(body,(u,j*b,h-.22),(u-.21*s,j*b,h),.055,hewn=True)
            beam(body,(x-a,v,h-.05),(x+a,v,h-.05),.117,.092,hewn=True)
            if wall or s>0:
                material=lime if plaster else wood
                colour=.91 if plaster else (.94,.48,.36) if kind=='barn' else .73
                beam(body,(x-a,v,h*.5),(x+a,v,h*.5),.064,h,material,colour)
                if near and not plaster:
                    for j in range(15):
                        p=x+(j-7)*2*a/15
                        beam(body,(p,v*1.055,.055),(p,v*1.055,h-.07),.022,2*a/15-.005,wood,
                             tuple(f*rng.uniform(.85,1.2) for f in colour) if isinstance(colour,tuple) else rng.uniform(.61,1.02))
            if wall:
                beam(body,(u,-b,h/2),(u,b,h/2),.071,h,lime if plaster else wood,.88)
                for j in (-1,1):
                    beam(body,(u+s*.046,0,.074),(u+s*.046,j*b,h-.08),.054,.07,hewn=True)
                if near:
                    for j in range(10):
                        v2=b*(j-4.5)/5
                        stone(body,(u,v2,.067),(.09,b*.125,.085),6,3,rng.uniform(.54,.92))
                if s>0 or W>1.6:
                    for j in (-1,1):
                        window(x+j*a*.63,v+s*.066,h*.56)
        if wall:
            door(x,-b-.077,min(.75,h-.105),.72 if kind in ('barn','storehouse','hall') else .39)
        else:
            beam(trim,(x-a,-b-.062,h-.07),(x+a,-b-.062,h-.07),.029,.045)
        gable(x,0,W,D,h,rise,tile,tint,wall)

    def stack(part,x,y,base,top,r=.115):
        beam(part,(x,y,base),(x,y,top),r*1.88,tile=rock,tint=brick)
        for i in range(8 if near else 1):
            z=top-.066*i
            beam(part,(x-r,y,z),(x+r,y,z),r*(2.4 if not i else 2),.059,rock,brick,True)
        beam(part,(x-r*.65,y,top+.032),(x+r*.65,y,top+.032),r*1.35,.012,rock,.06)

    def oven(x,y,r,h):
        turned(body,x,y,[(0,r),(.34*h,r),(.69*h,.88*r),(.88*h,.64*r),(h,.26*r)],rock,brick)
        if near:
            for i in range(3):
                course(body,x,y,.065+i*h*.18,r-.051,.17*h,12,brick)
        beam(body,(x,y-r-.021,.03),(x,y-r-.021,h*.46),.08,r*.64,rock,.055)
        beam(trim,(x-r*.47,y-r-.036,h*.47),(x+r*.47,y-r-.036,h*.47),.089,.061)
        stack(body,x,y,h*.9,h+.26,r*.24)

    if kind in ('hut','barn','hall','storehouse'):
        h,rise,tile,tint={
            'hut':(.714,.42,straw,.67),'barn':(.88,.69,wood,(.64,.69,.83)),
            'hall':(1.01,.81,straw,1.04),'storehouse':(.83,.31,wood,.96)
        }[kind]
        frame(0,w*.927,d*.9,h,rise,tile,tint)
        if kind=='hall':
            stack(roof,.71,.37,1.15,1.92,.16)
            for s in (-1,1):
                beam(trim,(s*.91,-1.18,.35),(s*.91,-1.18,.94),.037,.14)
                pole((s*1.34,0,1.83),(s*1.34,0,2.062),.057,part=roof)
        if kind=='barn':
            gable(0,0,.63,.57,1.61,.17,wood,.68,False)
            for s in (-1,1):
                for j in range(4):
                    beam(roof,(s*.213,0,1.43+.05*j),(s*.213,.18,1.43+.05*j),.043,.032)
                beam(roof,(-.225,s*.19,1.48),(.225,s*.19,1.48),.038,.241)
        if kind=='storehouse':
            for s in (-1,1):
                for j in range(3):
                    beam(body,(s*.77,-.72,.18+.234*j),(s*.77,.72,.18+.234*j),.073,.045,rock,iron)
    elif kind in ('smithy','brewery','timber_yard','bakery'):
        if kind=='bakery':
            frame(-.36,1.12,1.71,.78,.38,wood,brick)
            oven(.562,-.132,.354,.564)
        if kind=='timber_yard':
            frame(-.677,1.46,1.77,.776,.32,wood,.85,False)
            for y in (-.42,.32):
                for x in (.33,1.14):
                    for j in (-1,1):
                        pole((x,y+.16*j,0),(x,y-.09*j,.43))
                beam(body,(.168,y,.29),(1.32,y,.29),.16,.07,hewn=True)
            # Saw frame and braced trestles. No stockpile attached.
            for x in (.3,1.18):
                pole((x,.32,.3),(x,.32,.81))
            beam(body,(.28,.32,.739),(1.21,.32,.739),.06)
            beam(body,(.32,.32,.415),(1.17,.32,.415),.022,.076,rock,iron)
        if kind=='smithy':
            frame(0,1.78,1.72,.84,.32,rock,(.31,.32,.4),False)
            stack(body,-.5,.29,.03,1.39,.194)
            beam(body,(-.73,.026,.166),(-.21,.026,.166),.48,.33,rock,.5,True)
            turned(body,.28,-.36,[(0,.162),(.21,.137),(.27,.14)],wood,.66)
            for z,length,height in [(.292,.165,.048),(.35,.089,.098),(.42,.226,.063)]:
                beam(body,(.28-length,-.36,z),(.28+length,-.36,z),.17,height,rock,iron,True)
        if kind=='brewery':
            frame(0,1.77,1.78,.81,.25,straw,.77,False)
            for x in (-.49,0,.49):
                turned(body,x,-.24,[(.03,.166),(.22,.204),(.36,.195),(.486,.166)],wood,.89)
                for z,r in [(.102,.193),(.32,.211),(.438,.192)]:
                    turned(body,x,-.24,[(z,r),(z+.035,r)],rock,iron)
            stack(body,.46,.335,.04,1.28)
    elif kind=='kiln':
        oven(0,.105,.615,.86)
    elif kind in ('granary','mill'):
        granary=kind=='granary'
        z=.98 if granary else .86
        radius=.825 if granary else .618
        if granary:
            for i in range(8):
                a=i*tau/8
                x,y=.48*cos(a),.48*sin(a)
                pole((x,y,0),(x,y,.279),.064)
                turned(body,x,y,[(.18,.112),(.235,.13)],rock,.73)
            turned(body,0,0,[(.23,.572),(.34,.65),(z,.704)],wood,1)
            for v in (.345,.792,.935):
                turned(body,0,0,[(v,.711),(v+.042,.712)],wood,.42)
            for s in (-1,1):
                pole((s*.19,-.89,0),(s*.19,-.686,.481),.028)
            for i in range(4):
                pole((-.19,-.86+.043*i,.07+i*.104),(.19,-.86+.043*i,.07+i*.104),.024)
        else:
            turned(body,0,0,[(0,.61),(.18,.592),(z,.461)],lime,.88)
            if near:
                course(body,0,0,.08,.571,.156,18)
            turned(body,.571,-.581,[(0,.236),(.074,.242),(.108,.235)],rock,.65)
            turned(body,.571,-.581,[(.12,.219),(.23,.215)],rock,.97)
            pole((.666,-.542,.21),(.666,-.542,.41),.028)
        for i in range(15 if near else 8):
            a=tau*i/(15 if near else 8)
            if sin(a)<-.85: continue
            r=.637 if granary else .612
            pole((r*cos(a),r*sin(a),.265 if granary else .041),
                 ((radius-.13)*cos(a),(radius-.13)*sin(a),z),.032)
        door(0,-.715 if granary else -.61,.815 if granary else .642)
        n=6 if near else 2
        for i in range(n):
            h=z+i*.619/n
            r=radius*(1-i/n)
            turned(roof,0,0,[(h-.05,r),(h,r*1.01),(h+.679/n,max(.026,r-radius/n))],
                   straw if granary else wood,rng.uniform(.68,1.06),n=24)
        pole((0,0,z+.55),(0,0,z+.742),.052,part=roof)
    elif kind in ('mine','cellar'):
        mine=kind=='mine'
        h=.748 if mine else .47
        turned(body,0,.085,[(0,.841),(.45*h,.75),(.9*h,.513),(h,.297)],rock,
               .59 if mine else (.56,.66,.32),.846 if mine else .397)
        for i in range(21 if near else 8):
            a=i*tau/(21 if near else 8)
            if sin(a)<-.86: continue
            stone(body,(.67*cos(a),.063+(.55 if mine else .252)*sin(a),.142),
                  (.207,.183 if mine else .108,.24 if mine else .15),8 if near else 5,
                  5 if near else 3,rng.uniform(.41,.86))
        if mine:
            beam(body,(0,-.548,0),(0,-.548,.559),.41,.615,rock,.04)
            for s in (-1,1):
                beam(body,(s*.341,-.75,0),(s*.313,-.75,.615),.106,hewn=True)
                beam(body,(s*.344,-.771,.319),(s*.125,-.771,.582),.065,hewn=True)
                beam(body,(s*.169,-.95,.019),(s*.169,-.598,.019),.035,tile=rock,tint=iron)
            beam(body,(-.44,-.75,.606),(.44,-.75,.606),.117,hewn=True)
        else:
            door(0,-.334,.41,.438)
            for s in (-1,1):
                beam(body,(s*.305,-.226,0),(s*.305,-.226,.413),.383,.091,rock,.63)
    elif kind=='quarry':
        turned(body,0,0,[(.001,.85),(.041,.857)],rock,.41)
        for i in range(13):
            a=tau*i/13
            u,v=.647*cos(a),.645*sin(a)
            stone(body,(u,v,.13),(.217,.229,.126+.116*(1+sin(a))),10 if near else 5,5 if near else 3,rng.uniform(.51,1))
        pole((-.51,.171,0),(-.51,.171,1.19),.085)
        pole((-.68,.171,1.067),(.59,.171,1.067),.068)
        pole((-.51,.171,.341),(.26,.171,1.065),.049)
        for x in (-.556,.475):
            pole((x,.108,1.09),(x,.212,1.09),.09,iron)
        pole((.482,.122,1.08),(.482,.122,.474),.015,.91,tile=straw)
        for s in (-1,1):
            pole((.482,.122,.47),(.482+s*.068,.122,.358),.013,iron)
    elif kind=='well':
        for i in range(3 if near else 2):
            step=.127 if near else .197
            course(body,0,0,(i+.5)*step,.413,step*.97,12 if near else 8)
        turned(body,0,0,[(0,.388),(.023,.388)],rock,.048)
        for s in (-1,1):
            beam(body,(s*.523,0,0),(s*.523,0,.913),.098,hewn=True)
        pole((-.656,0,.675),(.648,0,.675),.051)
        pole((.629,0,.675),(.629,0,.51),.028,iron)
        pole((.616,0,.51),(.762,0,.51),.027)
        pole((.03,-.056,.7),(.03,-.056,.043),.014,tile=straw)
        if near:
            for i in range(10):
                pole((i*.024-.117,0,.675),(i*.024-.095,0,.675),.068,tile=straw)
        beam(trim,(-.564,0,.906),(.564,0,.906),.132,.106)
        gable(0,0,1.36,.941,.956,.298,wood,.81,False)
    elif kind=='food_rack':
        for s in (-1,1):
            for j in (-1,1):
                pole((s*.701,j*.253,0),(s*.72,-j*.048,.844),.043)
        pole((-.875,0,.744),(.875,0,.744),.049)
        for i in range(6):
            x=(i-2.5)*.216
            pole((x,0,.783),(x,0,.572),.012,.89,body,straw)
            turned(hung,x,0,[(.315,.058),(.379,.021),(.489,.078),(.56,.064),(.603,.022)],lime,(.77,.39,.17),.55,9)
    elif kind=='lean_to':
        for s in (-1,1):
            pole((s*.36,-.304,0),(s*.367,-.312,.631))
            pole((s*.362,.348,0),(s*.367,-.312,.63))
        pole((-.453,-.31,.585),(.453,-.31,.585),.048,part=trim)
        beam(body,(-.36,0,.055),(.36,0,.055),.625,.092,straw,.59)
        n=38 if near else 13
        for i in range(n):
            x=.836*((i+.5)/n-.5)
            pole((x,.401,rng.uniform(.015,.065)),(x,-.355,.676+rng.uniform(-.015,.015)),
                 .034 if near else .063,rng.uniform(.46,1.06),roof,straw)
        for y in (-.217,.254):
            pole((-.444,y,.429-y*.821),(.444,y,.429-y*.821),.022,part=roof)
    elif kind in ('paddock','chicken_cage'):
        pen=kind=='paddock'
        a,b=(1.367,1.367) if pen else (.387,.324)
        h=.46 if pen else .429
        n=6 if pen or not near else 12
        for s in (-1,1):
            for i in range(n):
                u=(2*i/n-1)*s
                for x,y in [(a*u,s*b),(s*a,-u*b)]:
                    pole((x,y,0),(x+rng.uniform(-.011,.011),y,h+rng.uniform(-.025,.025)),.044 if pen else .016)
            for z in (.152,.349) if pen else (.072,.4):
                beam(body,(-a,b*s,z),(a,b*s,z),.041,.061,hewn=True)
                beam(body,(a*s,-b,z),(a*s,b,z),.041,.061,hewn=True)
            beam(body,(-a/3,s*b,.131),(a/3,s*b,.371),.046,hewn=True)
        if pen:
            for s in (-1,1):
                pole((s*.458,-b,0),(s*.458,-b,.548),.063)
        else:
            beam(body,(-a,0,.025),(a,0,.025),.653,.05)
            beam(trim,(-a,-b,.397),(a,-b,.397),.046,.062)
            gable(0,0,.912,.796,.48,.172,wood,.87,False)
    else:
        raise ValueError(kind)
    return {name:p for name,p in dict(body=body,roof=roof,trim=trim,panes=panes,hung=hung).items() if p.faces}
