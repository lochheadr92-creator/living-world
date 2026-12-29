"""Tailored figure in bind pose. One unit is ten rig pixels.
The sleeves share the armhole vertices. Each trouser leg runs through the knee.
Blender +Z is up. Face the viewer along Blender -Y.
"""
from math import sin, cos, tau, pi


def make(k):
    near=k.near
    parts={}
    def part(name):
        return parts.setdefault(name,k.Part())

    def tube(name,n,rows,fn,tint=1):
        p=part(name)
        p.sweep([[fn(a*tau/n,j,*row) for a in range(n)] for j,row in enumerate(rows)],k.LIME,tint,True)

    def roundel(name,x,y,z,w,h,d,n=8,m=5,tint=1):
        def point(a,j,t):
            return x+w*sin(t)*sin(a),-(z+d*sin(t)*cos(a)),y-h*cos(t)
        tube(name,n if near else 5,[(.12+(pi-.24)*i/(m-1),) for i in range(m)] if near else [(.21,),(pi/2,),(pi-.21,)],point,tint)

    def lathe(name,n,rows,tint=1,fold=0):
        def point(a,j,h,w,d,z=0):
            r=1+fold*sin(7*a+2*h)
            return w*sin(a)*r,-z-d*cos(a)*r,h
        tube(name,n if near else min(n,7),rows,point,tint)

    # Closed bodice with two openings sewn directly to continuous sleeves.
    p=part('coat')
    n=16 if near else 8
    body=[(-.02,.428,.311),(.14,.367,.285),(.213,.366,.286),(.27,.39,.307),
          (.44,.4,.31),(.62,.445,.326),(.78,.46,.34),(.973,.443,.306),
          (1.064,.359,.243),(1.138,.23,.186),(1.14,.16,.14)]
    if not near: body=[body[i] for i in (0,1,5,7,8,10)]
    bottom,top=(5,8) if near else (2,4)
    half=2 if near else 1
    def face(ids,shade=1):
        p.faces.append(ids)
        for idx in ids:
            x,y,z=p.points[idx]
            p.corners.append(((x*.7+.5,z*.88), (shade,shade,shade,1),True))
    for j,(h,w,d) in enumerate(body):
        for i in range(n):
            a=i*tau/n
            r=1+.027*cos(7*a+h*6)
            p.points.append((w*r*sin(a),-d*r*cos(a),h))
        for i in range(n):
            if j==0: continue
            if bottom<j<=top and any(center-half<=i<center+half for center in (n//4,3*n//4)): continue
            u=j*n+i
            v=j*n+(i+1)%n
            face([u-n,v-n,v,u],.8 if j in (1,2) else 1)
    for j in (0,len(body)-1): face([j*n+i for i in range(n)])
    for sign in (1,-1):
        c=n//4 if sign==1 else 3*n//4
        left,right=c-half,c+half
        rim=([bottom*n+i for i in range(left,right)] +
             [j*n+right for j in range(bottom,top)] +
             [top*n+i for i in range(right,left,-1)] +
             [j*n+left for j in range(top,bottom,-1)])
        count=len(rim)
        # Axis along X. The first two rows round the shoulder into the armhole.
        rows=[(.507,.166,.915),(.595,.177,.922),(.73,.166,.931),(.847,.155,.93),
              (.916,.165,.93),(.976,.163,.93),(1.02,.176,.93),(1.083,.154,.93),(1.19,.153,.93),(1.235,.137,.93)]
        for x,r,h in rows if near else rows[::3]:
            ring=[]
            for i in range(count):
                a=tau*(i-half)/count
                rad=r*(1+.039*sin(4*a+17*x))
                ring.append(len(p.points))
                p.points.append((sign*x,sign*rad*sin(a),h-rad*cos(a)))
            for i in range(count): face([rim[i-1],rim[i],ring[i],ring[i-1]],.87 if x==.976 else 1)
            rim=ring
        face(rim,.64)
    # Remove internal unused vertices from the armhole grid.
    used=sorted({i for f in p.faces for i in f})
    remap={old:new for new,old in enumerate(used)}
    p.points=[p.points[i] for i in used]
    p.faces=[[remap[i] for i in f] for f in p.faces]

    # Separate materials follow the same bones on each side. Axial distance along +X.
    def along(name,rows,n):
        tube(name,n if near else 5,rows,lambda a,j,x,r:(x,r*sin(a),.93-r*cos(a)))
    along('cuff',[(1.138,.146),(1.151,.182),(1.247,.178),(1.263,.143)] if near else [(1.15,.179),(1.26,.176)],12)
    along('wrist',[(1.18,.114),(1.31,.115),(1.432,.081),(1.496,.096),(1.57,.088),(1.622,.035)] if near else [(1.18,.114),(1.52,.099),(1.61,.054)],10)
    if near:
        roundel('wrist',1.519,.991,.059,.072,.054,.047,6,4)
        for i in range(3):
            roundel('wrist',1.571,.874+i*.049,.023,.051,.028,.055,5,3)
    # A single folded leg, reused for both sides. Below the roll the boot takes over.
    lathe('leg',10,[(h,r,r*.92) for h,r in ([(-.82,.131),(-.68,.165),(-.62,.186),(-.56,.158),(-.49,.162),
        (-.442,.157),(-.39,.162),(-.25,.158),(-.08,.16),(.08,.12)] if near else [(-.82,.146),(-.49,.17),(.08,.21)])],fold=.035)
    lathe('boot',10,[(-1.012,.136,.235,.083),(-.958,.164,.27,.087),(-.90,.158,.248,.062),(-.84,.142,.177,.016),
        (-.81,.146,.151),(-.763,.145,.149),(-.664,.173,.172),(-.654,.194,.186),(-.594,.195,.186),(-.585,.172,.176)]
        if near else [(-1,.153,.256,.08),(-.884,.152,.195,.033),(-.619,.182,.18)],lambda j:.46 if j==0 else .76 if j==6 else 1)
    # Both lengths use the same pleats, with different leg weights in the page.
    def skirt(a,j,h,r):
        f=-h
        fold=1+f*(.061*sin(8*a+f)+.026*cos(13*a-.4))
        return r*fold*sin(a),-.849*r*fold*cos(a),h+.016*f*sin(5*a)
    rows=[(-1,.717),(-.972,.715),(-.915,.704),(-.872,.69),(-.764,.676),(-.46,.611),(-.28,.54),(-.06,.444),(.146,.352)]
    tube('skirt',24 if near else 8,rows if near else [rows[i] for i in (0,5,8)],skirt)
    # Identical rows and angular samples keep the cloth together at bent knees.
    def apron(a,j,h,r):
        i=round(a*16/tau)
        x,y,z=skirt((min(i,15-i)-3.5)*tau/24,j,h,r)
        return x,y-.022-.014*(i>=8),z
    if near:
        tube('apron',16,rows[4:],apron)
    else:
        tube('apron',6,[rows[4],rows[8]],lambda a,j,h,r:apron(round(a*6/tau)*3*tau/16,j,h,r))
    lathe('belt',16,[(.067,.421,.351),(.093,.433,.355),(.188,.417,.345),(.207,.4,.336)] if near else [(.075,.442,.372),(.192,.42,.36)])
    if near:
        for i in (-1,1):
            k.beam(part('buckle'),(-.083,-.361,.14+i*.067),(.083,-.361,.14+i*.067),.022)
            k.beam(part('buckle'),(i*.073,-.362,.076),(i*.073,-.362,.205),.021)
        roundel('pouch',.378,.012,.217,.124,.127,.088)
        roundel('pouch',.38,.063,.24,.128,.068,.072,7,3,.78)
    # Sash winds around the shoulders and crosses the chest and back.
    def sash(a,j,h):
        return (.448+.036*sin(a))*sin(a),-(.381+.022*h)*cos(a),.59+.378*sin(a)+h
    tube('sash',28 if near else 9,[(-.109,),(-.085,),(.084,),(.11,)] if near else [(-.086,),(.086,)],sash)
    lathe('collar',12,[(1.021,.223,.279,.033),(1.049,.239,.289,.036),(1.154,.228,.261,.034),(1.169,.186,.204,.026)] if near else [(1.064,.214,.221),(1.19,.188,.195)])
    lathe('neck',9,[(1.012,.139,.136),(1.363,.132,.135)])
    lathe('cloak',10,[(-.34,.542,.132,-.327),(.62,.473,.085,-.31),(1.021,.399,.105,-.242)],fold=.07)
    head=[(-.327,.104,.142,.066),(-.29,.18,.218,.064),(-.245,.23,.264,.046),(-.158,.279,.294,.037),
          (-.083,.304,.317,.018),(.037,.307,.319),(.115,.308,.313),(.196,.275,.274),(.296,.187,.184),(.341,.085,.086)]
    lathe('face',18,head if near else [head[i] for i in (0,3,5,7,9)])
    if near:
        lathe('face',8,[(-.116,.022,.029,.322),(-.088,.054,.061,.344),(-.043,.036,.048,.334),(.066,.019,.022,.299)])
        for side in (-1,1):
            roundel('face',side*.298,-.046,.002,.056,.092,.056,7,4,(1,.8,.72))
            roundel('brows',side*.13,.113,.293,.073,.013,.024,7,3)
    roundel('tuft',.085,.376,.095,.138,.084,.107,6,4)
    for side in (-1,1):
        roundel('locks',side*.296,-.019,.106,.051,.165,.074,6,4)
    # Eye paint follows lid closure. Separate mouth bone follows speech.
    for side in (-1,1):
        if near:
            roundel('eyes',side*.121,.016,.287,.051,.035,.029,10,5,(.99,.94,.84))
            roundel('eyes',side*.117,.016,.308,.033,.033,.016,8,4,(.105,.062,.033))
            roundel('eyes',side*.117,.018,.322,.022,.028,.009,6,3,(.015,.009,.005))
            roundel('eyes',side*.105,.032,.329,.009,.009,.005,4,3)
        else:
            roundel('eyes',side*.117,.018,.307,.048,.039,.027,tint=.034)
    roundel('mouth',0,-.199,.33,.065,.014,.012,8,3)
    def hair(a,j,t):
        angle=a+.12*sin(2*t+3*a)
        limit=2.115-.994*max(.0,cos(a))**.5-.52*min(0,cos(a))+.063*sin(7*a)
        b=t*limit
        r=(.355+.006*sin(13*a+1.6*t)+.006*cos(7*a))*sin(b)
        return r*sin(angle),.032-r*1.08*cos(angle),.401*cos(b)+.019
    tube('hair',24 if near else 8,[(i,) for i in ([.04,.165,.295,.47,.67,.84,.96,1] if near else [.1,.69,1])],hair)
    if near:
        # Plait and beard only for people whose silhouette calls for them.
        for i in range(3):
            def lock(a,j,t):
                phase=t*25+tau*i/3
                r=.048-.022*t
                return .256+.07*sin(pi*t)+r*(sin(phase)+sin(a)),.11-.496*min(1,t*1.95)+r*(cos(a)-.49*sin(2*phase)),-.096-.968*t
            tube('braid',4,[(j/15,) for j in range(16)],lock,.79+i*.105)
        def beard(a,j,t):
            r=(.334-.122*t+.008*cos(11*a))
            return r*sin(a),-.069-.916*r*cos(a),-.125-.246*t+.141*(1-t)*sin(a)**2-.041*t*cos(a)-.11*(1-t)*max(0,cos(a))**8
        tube('beard',20,[(0,),(.31,),(.83,),(1,)],beard)
    else:
        roundel('braid',.264,-.49,.173,.075,.616,.083)
        roundel('beard',0,-.281,.139,.244,.19,.119)
    roundel('bun',0,.156,-.326,.152,.157,.151)
    lathe('hat',12,[(.14,.363,.385),(.187,.388,.399),(.222,.371,.384),(.347,.311,.317),(.427,.217,.215),(.476,.086,.085)] if near else [(.148,.39,.393),(.401,.227,.227)])
    lathe('scarf',12,[(.073,.36,.376),(.183,.361,.393)])
    # UVs use the whole repeating swatch. The sleeve grid already has cloth coordinates.
    for name,p in parts.items():
        if name!='coat':
            p.corners=[(((u*2-1.045)/.91,(v*2-1.045)/.91),c,s) for (u,v),c,s in p.corners]
    return parts
