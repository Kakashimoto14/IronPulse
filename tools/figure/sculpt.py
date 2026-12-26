"""Muscle sculpting + soft muscle masks. Every muscle is a region drawn on the body: a polygon on the torso or a path along a limb."""
import bpy,numpy as np,json
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import scipy.sparse as sp
z=np.load('sub.npz');q=z['q'];N=len(z['m'])
J=json.load(open('joints.json'))
IDS=dict(upper_chest=1,mid_chest=2,front_delts=3,side_delts=4,rear_delts=5,traps=6,lats=7,rhomboids=8,lower_back=9,biceps=10,triceps=11,brachioradialis=12,wrist_flexors=13,pronators=14,abs=15,obliques=16,glutes=17,quads=18,hamstrings=19,calves=20)
r=np.concatenate([q[:,i] for i in range(4)]*2);c=np.concatenate([q[:,(i+1)%4] for i in range(4)]+[q[:,(i-1)%4] for i in range(4)])
A=sp.coo_matrix((np.ones(len(r)),(r,c)),(N,N)).tocsr();A.data[:]=1;A=sp.diags(1/np.asarray(A.sum(1)).ravel())@A
tri=np.vstack([q[:,[0,1,2]],q[:,[0,2,3]]])
def normals(P):
    n=np.zeros_like(P);f=np.cross(P[tri[:,1]]-P[tri[:,0]],P[tri[:,2]]-P[tri[:,0]])
    for i in range(3): np.add.at(n,tri[:,i],f)
    return n/(np.linalg.norm(n,axis=1)[:,None]+1e-12)
def joint(k,name): return (np.array(J[k][name])-[0,float(z[k+'y']),0])*.1
S=lambda x:np.clip(x,0,1)**2*(3-2*np.clip(x,0,1))
def polydist(pts,poly):
    poly=np.array(poly,float);n=len(poly);d=np.full(len(pts),1e9);inside=np.zeros(len(pts),bool)
    for i in range(n):
        a,b=poly[i],poly[(i+1)%n];ab=b-a;t=np.clip(((pts-a)@ab)/(ab@ab),0,1);d=np.minimum(d,np.linalg.norm(pts-a-t[:,None]*ab,axis=1))
        c=((a[1]>pts[:,1])!=(b[1]>pts[:,1]));x=(b[0]-a[0])*(pts[:,1]-a[1])/(b[1]-a[1]+1e-12)+a[0];inside^=c&(pts[:,0]<x)
    return np.where(inside,d,-d)
def build(k):
    P=z[k].copy();sex=k;M0=z['m']
    # polygons are drawn on the male; the female shares vertex order, so regions carry over
    G=M0;nG=normals(G);ax=abs(G[:,0]);bvh=BVHTree.FromPolygons(G.tolist(),tri.tolist())
    masks={};hgt=np.zeros(N)
    jn=lambda n:joint('m',n)
    sh=jn('upperarm01.L____head');el=jn('lowerarm01.L____head');wr=jn('wrist.L____head')
    hip=jn('upperleg01.L____head');kn=jn('lowerleg01.L____head');an=jn('foot.L____head')
    GA=G*[1,1,1];GA=np.c_[ax,G[:,1],G[:,2]];nA=np.c_[nG[:,0]*np.sign(G[:,0]+1e-9),nG[:,1:]]
    armness=S((ax-.205)/.03)*(G[:,1]<1.42)
    def add(m,mask,h=0,idname=None):
        nonlocal hgt
        if idname: masks[idname]=np.maximum(masks.get(idname,0),mask)
        hgt=np.maximum(hgt,h*mask) if h else hgt
    def dome(d,soft): t=np.clip(d/soft,0,1);return 1-(1-t)**2.2
    def poly(name,space,pts,h,soft=.03,idn=None,m=1.):
        if space=='f': w=S((nA[:,2]+.15)/.3);xy=np.c_[ax,G[:,1]]
        elif space=='b': w=S((-nA[:,2]+.25)/.35);xy=np.c_[ax,G[:,1]]
        else:
            phi=np.degrees(np.arctan2(ax,G[:,2]-.03));xy=np.c_[phi/90*.16,G[:,1]];pts=[(a/90*.16,b) for a,b in pts];w=1-armness
        if space!='p': w=w*(1-S((ax-.235)/.03))
        add(name,dome(polydist(xy,pts),soft)*w*m,h,idn)
    def path(name,pts,wid,h,idn=None,p=2.2,lim=None):
        pts=np.array(pts);nn=[];pp=[]
        for a in pts:
            loc,no,_,_=bvh.find_nearest(Vector(a));pp.append(loc);nn.append(no)
        pp=np.array(pp);nn=np.array(nn)
        # resample smoothly
        s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(pp,axis=0),axis=1))];u=np.linspace(0,s[-1],24)
        from scipy.interpolate import PchipInterpolator as I
        C=I(s,pp)(u);CN=I(s,nn)(u);CW=I(s,wid)(u)
        D=GA[:,None]-C[None];a=(D*CN[None]).sum(2);d=np.sqrt(np.maximum((D**2).sum(2)-.55*a*a,0))
        e=d/CW;j=e.argmin(1);e=e[np.arange(N),j];face=S(((nA*CN[j]).sum(1)+.25)/.5)
        add(name,(1-np.clip(e,0,1)**p)**1.0*face*(e<1),h,None)
        if idn: add(name,S((1.42-e)/.42)*S((nA*CN[j]).sum(1)*1.6+.5),0,idn)
    def limb(a,b,front=(0,0,1)):
        ax_=(b-a);L=np.linalg.norm(ax_);x=ax_/L;f=np.array(front,float);f-=x*(f@x);f/=np.linalg.norm(f);o=np.cross(x,f)
        if o[0]<0:o=-o
        def at(t,deg):
            th=np.radians(deg);d=f*np.cos(th)+o*np.sin(th);o0=a+ax_*t;h=bvh.ray_cast(Vector(o0+d*.16),Vector(-d),.16)
            return np.array(h[0]) if h[0] is not None else o0+d*.05
        return at
    UA=limb(sh,el);FA=limb(el,wr);TH=limb(hip,kn);SH=limb(kn,an)
    # --- torso
    pec=[(.006,1.40),(.10,1.418),(.18,1.408),(.232,1.375),(.243,1.345),(.205,1.305),(.155,1.262),(.10,1.243),(.05,1.247),(.006,1.262)]
    if k=='m': poly('pec','f',pec,.0105,.034)
    poly('u','f',[(.004,1.40),(.10,1.42),(.18,1.41),(.235,1.38),(.225,1.352),(.10,1.352),(.004,1.342)],0,.016,'upper_chest')
    poly('m','f',[(.004,1.345),(.10,1.355),(.225,1.355),(.245,1.34),(.205,1.30),(.155,1.258),(.10,1.238),(.05,1.243),(.004,1.258)],0,.014,'mid_chest')
    fs=1 if k=='m' else .55
    for y1,y0,w1,w0 in((1.232,1.189,.055,.060),(1.183,1.137,.061,.060),(1.130,1.078,.060,.058)):
        poly('abs','f',[(.0045,y1),(w1,y1+.006),(w0,y0),(.0045,y0)],.0078*fs,.021)
    poly('abs','f',[(.0045,1.071),(.057,1.071),(.045,.99),(.02,.93),(.0045,.92)],.0055*fs,.026)
    poly('abs','f',[(-.02,1.238),(.062,1.24),(.064,1.08),(.048,.97),(.02,.92),(-.02,.92)],0,.012,'abs')
    poly('obl','p',[(37,1.205),(60,1.19),(88,1.13),(98,1.06),(85,.995),(55,.975),(36,1.02),(36,1.10)],.0055*fs,.03,'obliques')
    for i in range(4):
        y=1.275-i*.027;poly('ser','p',[(50+i*1.5,y-.022),(53+i,y-.004),(74,y+.018),(78,y+.006),(66,y-.014)],.0055*fs,.012,'obliques',.9)
    poly('trap','b',[(-.02,1.50),(.045,1.478),(.12,1.452),(.19,1.44),(.175,1.412),(.095,1.392),(.06,1.33),(.032,1.25),(.006,1.165),(-.02,1.165)],.0065*fs,.028,'traps')
    poly('trapf','f',[(.045,1.50),(.05,1.47),(.12,1.446),(.17,1.446),(.17,1.47),(.06,1.52)],.0,.02,'traps')
    poly('rh','b',[(.012,1.385),(.085,1.385),(.085,1.30),(.05,1.255),(.012,1.25)],0,.016,'rhomboids')
    poly('inf','b',[(.075,1.385),(.17,1.392),(.215,1.355),(.17,1.325),(.085,1.302)],.0072*fs,.024,'rhomboids',.8)
    poly('lat','p',[(163,1.285),(140,1.31),(112,1.322),(92,1.305),(88,1.24),(99,1.17),(125,1.10),(158,1.085),(167,1.18)],.0085*fs,.035,'lats')
    poly('ere','b',[(.007,1.235),(.042,1.20),(.058,1.09),(.05,1.0),(.007,.985)],.0078*fs,.026,'lower_back')
    poly('glu','b',[(.004,1.02),(.055,1.045),(.115,1.02),(.145,.96),(.13,.895),(.075,.862),(.012,.872)],.004,.045,'glutes')
    poly('gm','p',[(100,1.03),(130,1.04),(125,.985),(100,.95),(85,.98)],.004*fs,.03,'glutes',.7)
    # --- shoulder and arm
    path('fd',[(.15,1.43,.06),(.225,1.40,.055),(.285,1.345,.03),(.318,1.298,.0)],[.018,.034,.031,.012],.0085*fs,'front_delts')
    path('sd',[(.19,1.452,.0),(.262,1.425,.0),(.312,1.352,-.01),(.328,1.298,-.01)],[.016,.031,.031,.012],.009*fs,'side_delts')
    path('rd',[(.13,1.42,-.07),(.215,1.40,-.06),(.28,1.35,-.045),(.318,1.30,-.02)],[.016,.031,.030,.012],.0085*fs,'rear_delts')
    path('bi',[UA(.28,-12),UA(.55,-5),UA(.78,-2),UA(1.0,-5)],[.016,.033,.031,.014],.0095*fs,'biceps')
    path('br',[UA(.55,82),UA(.75,75),UA(.98,60)],[.010,.016,.012],.0045*fs,'biceps')
    path('tl',[UA(.2,232),UA(.42,222),UA(.65,215),UA(.85,200)],[.018,.032,.028,.012],.008*fs,'triceps')
    path('ta',[UA(.22,150),UA(.42,140),UA(.62,142),UA(.85,165)],[.014,.030,.027,.012],.0095*fs,'triceps')
    path('bra',[UA(.86,72),FA(.05,55),FA(.28,45),FA(.6,35)],[.012,.024,.023,.010],.0065*fs,'brachioradialis')
    path('ext',[FA(.03,110),FA(.25,125),FA(.5,130),FA(.8,125)],[.014,.024,.020,.010],.0055*fs,'brachioradialis')
    path('fl',[FA(.05,250),FA(.28,240),FA(.5,250),FA(.85,280)],[.016,.030,.025,.011],.006*fs,'wrist_flexors')
    path('pr',[FA(-.02,310),FA(.18,330),FA(.42,350)],[.012,.021,.012],.004*fs,'pronators')
    # --- legs
    ls=1 if k=='m' else .6
    path('rf',[TH(.10,18),TH(.35,8),TH(.6,5),TH(.84,2)],[.022,.040,.036,.016],.0085*ls,'quads')
    path('vl',[TH(.14,62),TH(.4,58),TH(.65,50),TH(.88,38)],[.022,.043,.040,.018],.0085*ls,'quads')
    path('vm',[TH(.42,-32),TH(.66,-38),TH(.84,-42),TH(.95,-35)],[.014,.030,.033,.018],.0105*ls,'quads')
    path('ad',[TH(.10,-60),TH(.3,-70),TH(.55,-80)],[.02,.036,.018],.004*ls)
    path('bf',[TH(.20,165),TH(.45,152),TH(.7,145),TH(.95,135)],[.020,.038,.031,.014],.0085*ls,'hamstrings')
    path('st',[TH(.18,205),TH(.45,205),TH(.7,212),TH(.95,228)],[.020,.036,.031,.013],.0085*ls,'hamstrings')
    path('gm2',[SH(.02,210),SH(.2,212),SH(.38,215),SH(.52,205)],[.016,.036,.034,.012],.0095*ls,'calves')
    path('gl2',[SH(.02,155),SH(.2,143),SH(.36,140),SH(.47,150)],[.016,.033,.031,.012],.0085*ls,'calves')
    path('so',[SH(.35,95),SH(.52,100),SH(.72,125)],[.012,.020,.010],.004*ls,'calves')
    path('so2',[SH(.4,265),SH(.55,260),SH(.75,230)],[.012,.018,.010],.004*ls,'calves')
    path('ti',[SH(.10,38),SH(.3,32),SH(.6,20)],[.014,.021,.010],.0045*ls)
    # clavicle ridge
    path('cl',[(.03,1.425,.09),(.09,1.44,.075),(.16,1.452,.035)],[.007,.008,.007],.0032*fs)
    # nipples, navel and pelvis detail out
    sm=np.zeros(N)
    c0=J  # chest smoothing
    if k=='m':
        sm=np.maximum(sm,S(1-np.hypot(ax-.095,G[:,1]-1.26)/.035)*(G[:,2]>.05))
    else:
        F_=z['f'];tip=F_[(ax>.02)&(ax<.14)&(G[:,1]>1.2)&(G[:,1]<1.36)][:,2].max();ti=np.where((F_[:,2]>tip-1e-6)&(ax>.02)&(ax<.14)&(G[:,1]>1.2)&(G[:,1]<1.36))[0][0]
        sm=np.maximum(sm,S(1.25-np.sqrt((abs(F_[:,0])-abs(F_[ti,0]))**2+(F_[:,1]-F_[ti,1])**2)/.075)*(F_[:,2]>.0))
    sm=np.maximum(sm,S(1.3-np.hypot(G[:,0],G[:,1]-1.055)/.022)*(G[:,2]>.05)*.7)
    sm=np.maximum(sm,S(1.2-np.hypot(G[:,0]/.05,(G[:,1]-.89)/.08))*(G[:,2]>-.02)*.8)
    for _ in range(60 if k=='m' else 260): P=P+(A@P-P)*(sm*.6)[:,None]
    if k=='f':
        from scipy.sparse.linalg import spsolve
        cx,cy=abs(F_[ti,0]),F_[ti,1];d=np.hypot(abs(P[:,0])-cx,P[:,1]-cy);fr=(P[:,2]>.02)
        m=(d<.062)&fr;L=(sp.identity(N)-A).tocsr();i=np.where(m)[0];o_=np.where(~m)[0]
        P[i]=spsolve(L[i][:,i].tocsc(),-(L[i][:,o_]@P[o_]))
        w=S(1-abs(d-.062)/.03)*fr
        for _ in range(80): P=P+(A@P-P)*(w*.6)[:,None]
        d=np.hypot((abs(P[:,0])-cx*.92)/1.05,(P[:,1]-cy-.004));P[:,2]+=.026*(1-np.clip(d/.078,0,1)**2)**2*fr
    # keep the sculpt crisp but free of vertex noise
    for _ in range(2): hgt=hgt*.5+(A@hgt)*.5
    n=normals(P)
    for _ in range(3): n=A@n
    n/=np.linalg.norm(n,axis=1)[:,None]
    limbmask=1.0
    P=P+n*(hgt-.0022*(k=='m')*S((G[:,1]-.12)/.1)*S((1.44-G[:,1])/.05)*S((.50-ax)/.05))[:,None]
    P=(P+P[MIR]*[-1,1,1])/2
    for kk in masks:
        m=masks[kk]
        for _ in range(2): m=m*.5+(A@m)*.5
        masks[kk]=m
    return P,masks,sm
from scipy.spatial import cKDTree
MIR=cKDTree(z['m']).query(z['m']*[-1,1,1])[1]
if __name__=='__main__':
    o={'q':q}
    for k in'mf':
        P,mk,_=build(k);o[k]=P;o[k+'mask']=np.stack([mk[n] for n in IDS],1)
    np.savez('sculpt.npz',**o)
    from shot import scene
    col=np.full((N,3),.55);pal=np.random.default_rng(4).uniform(.05,1,(20,3));Mk=o['mmask'];w=Mk.max(1);col=col*(1-w[:,None])+pal[Mk.argmax(1)]*w[:,None]
    I=[(o['m'],q,(i*1.05,0,0),y) for i,y in enumerate((0,35,90,180,215))]+[(o['f'],q,(i*1.05,0,-1.85),y) for i,y in enumerate((0,35,90,180,215))]
    scene(I,'/tmp/figure-s1.png',(2000,1500),5.2,(2.1,0,0),samples=12)
    scene(I[:5],'/tmp/figure-s2.png',(2000,760),5.2,(2.1,0,.9),samples=8,colors=[col])
