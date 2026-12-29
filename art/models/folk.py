"""Profiles in the local axes of person_mesh. Y runs up, +Z looks forward."""
from math import sin,cos,tau

# section count, rings (height, radius, optional shade), far section count and ring indices
profiles = {
    'oval': (8,[(-.992,.16),(-.72,.71),(-.27,.965),(.27,.965),(.72,.71),(.992,.16)],5,[0,2,5]),
    'face': (16,[(-.98,.28,.71),(-.81,.59),(-.54,.8),(-.28,.944),(.09,1),(.46,.99),(.79,.76),(.99,.21)],7,[0,2,4,7]),
    'tunic': (16,[(-1,.98,.66),(-.96,1.02),(-.89,.99,.56),(-.76,.97),(-.41,.81,.71),(-.27,.82),(.17,.93),(.58,1),(.83,.95),(.99,.5,.67)],6,[0,4,7,9]),
    'sleeve': (10,[(-1,.77,.65),(-.88,.81),(-.73,.76),(-.57,.84),(.26,.95),(.65,1),(.91,.84),(.995,.39)],5,[0,5,7]),
    'band': (8,[(-1,.93,.66),(-.74,1.02),(.74,1.02),(1,.93,.73)],5,[0,3]),
    'boot': (12,[(-1,.88,.36),(-.83,1,.42),(-.65,1,.6),(-.59,.95),(-.18,.94),(.23,.86),(.69,.7),(.99,.54)],5,[0,3,7]),
    'hairCap': (18,[(-.52,.9,.52),(-.34,1,.84),(.02,1.04),(.39,.98),(.7,.84),(.91,.55),(1,.18)],6,[0,3,6]),
    'forearm': (8,[(-.98,.37),(-.79,.67),(-.23,.76),(.41,1),(.75,.92),(.98,.38)],5,[0,3,5]),
    'shin': (8,[(-.99,.51,.64),(-.78,.83),(-.59,.71),(-.17,.91),(.39,1),(.67,.87),(.99,.45)],5,[0,4,6]),
}


def make(kit):
    parts={}
    for name,(n,profile,low,subset) in profiles.items():
        part=parts[name]=kit.Part()
        if not kit.near:
            n=low
            profile=[profile[i] for i in subset]
        rings=[]
        for h,r,*_ in profile:
            ring=[]
            for i in range(n):
                a=tau*i/n
                x,z,y=r*sin(a),r*cos(a),h
                if name=='boot':
                    # Narrow heel, toe box and a stepped sole.
                    x*=.96+.15*cos(a)
                    z-=max(0,h+.25)*.29
                    y+=.12*max(z,0)**3
                elif name=='face':
                    x*=1+.055*max(0,-h)
                    z+=.057*max(0,-h)-.033*max(0,z)**4
                elif name=='band':
                    x*=1.065
                    z*=1.08
                elif name=='hairCap':
                    k=(1-h)/1.52
                    y+=k*k*(.49*cos(a)+.18*sin(7*a))
                    x*=1+.075*sin(8*a+2*h)
                    z*=1+.068*sin(8*a+2*h)
                elif name in ('tunic','sleeve','shin'):
                    fold=1+.066*sin(5*a+h)+.027*sin(7*a-h)
                    x*=fold
                    z*=fold*(.91 if name=='tunic' and h>-.6 else 1)
                    if name=='tunic': y+=.046*sin(3*a+.2)*(1-h)*.5
                ring.append((x,-z,y))
            rings.append(ring)
        def shade(j):
            return profile[j][2] if len(profile[j])>2 else 1
        part.sweep(rings,kit.LIME,shade,True)
        # Unpack the atlas island for the game's own repeating cloth, braid, skin, leather and hair layers.
        part.corners=[(((u*2-1.045)/.91,(v*2-1.045)/.91),c,s) for (u,v),c,s in part.corners]
    return parts
