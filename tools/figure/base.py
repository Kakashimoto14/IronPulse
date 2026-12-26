"""Clean base: posed-neutral bodies from CC0 MakeHuman targets, faceless head, no interior faces. Output cage.npz"""
import numpy as np, json, sys
from mh import *
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import scipy.sparse as sp
V,F=load_base(); body=[tuple(f) for f in F['body']]
nb=max(max(f) for f in body)+1
def person(sex,mus,lean,extra=()):
    P=V.copy()
    for r in('african','asian','caucasian'): P+=target(f'macrodetails/{r}-{sex}-young')/3
    for wn,w in(('averageweight',1-lean),('minweight',lean)):
        P+=target(f'macrodetails/universal-{sex}-young-maxmuscle-{wn}')*mus*w
        P+=target(f'macrodetails/universal-{sex}-young-averagemuscle-{wn}')*(1-mus)*w
        P+=target(f'macrodetails/proportions/{sex}-young-maxmuscle-{wn}-idealproportions')*w*(.9 if sex=='male' else .7)
    for t,w in extra: P+=target(t)*w
    return P
LR=lambda n,w:[(f'armslegs/{s}-{n}',w) for s in 'lr']
male=person('male',1.15,.35, LR('upperarm-muscle-incr',.75)+LR('upperarm-shoulder-muscle-incr',.65)+LR('lowerarm-muscle-incr',.6)+LR('upperleg-muscle-incr',.6)+LR('lowerleg-muscle-incr',.6)+[('torso/torso-muscle-pectoral-incr',.7),('torso/torso-muscle-dorsi-incr',.7),('torso/torso-vshape-incr',.35),('buttocks/buttocks-volume-incr',.2),('head/head-scale-horiz-incr',.1)])
female=person('female',1.0,.3, LR('upperarm-muscle-incr',.25)+LR('upperarm-shoulder-muscle-incr',.3)+LR('upperleg-muscle-incr',.45)+LR('lowerleg-muscle-incr',.35)+[('torso/torso-muscle-dorsi-incr',.35),('buttocks/buttocks-volume-incr',.45)])
# joints (from the rig's joint helper vertices)
R=json.load(open(D+'rigs/default.mhskel'))
def joints(P): return {k:P[v].mean(0) for k,v in R['joints'].items()}
Jm,Jf=joints(male),joints(female)
# --- interior faces of the head (mouth bag, eye sockets)
P=male; Hc=Jm['head____head']; headtop=P[:nb,1].max()
bvh=BVHTree.FromPolygons(P[:nb].tolist(),body)
rng=np.random.default_rng(1); dirs=rng.normal(size=(160,3)); dirs/=np.linalg.norm(dirs,axis=1)[:,None]
neckY=Jm['neck02____head'][1]
keep=[]
for f in body:
    c=P[list(f)].mean(0)
    if c[1]<neckY+.1: keep.append(True);continue
    a,b,c2=P[f[0]],P[f[1]],P[f[2]]; n=np.cross(b-a,c2-a);n/=np.linalg.norm(n)+1e-12
    d=dirs*np.sign(dirs@n)[:,None]; o=c+n*.004
    esc=sum(bvh.ray_cast(Vector(o),Vector(x))[0] is None for x in d)/len(d)
    keep.append(esc>.10)
faces=[f for f,k in zip(body,keep) if k]
# largest component, plus fill holes
def comps(fs):
    r=np.concatenate([[f[0]]*(len(f)-1) for f in fs]);c=np.concatenate([list(f[1:]) for f in fs])
    g=sp.coo_matrix((np.ones(len(r)),(r,c)),(nb,nb)); return sp.csgraph.connected_components(g,False)[1]
import scipy.sparse.csgraph
lab=comps(faces); big=np.bincount([lab[f[0]] for f in faces]).argmax(); faces=[f for f in faces if lab[f[0]]==big]
def loops(fs):
    e={}
    for f in fs:
        for a,b in zip(f,f[1:]+f[:1]): e[(a,b)]=1
    nxt={}
    for a,b in e:
        if (b,a) not in e: nxt.setdefault(b,[]).append(a)
    out=[]
    while nxt:
        s=next(iter(nxt)); L=[s]; 
        while True:
            q=nxt[L[-1]]; n=q.pop()
            if not q: del nxt[L[-1]]
            if n==s or n not in nxt and n!=s: break
            L.append(n)
        out.append(L)
    return out
Ls=loops(faces); print('faces',len(faces),'loops',[len(l) for l in Ls])
extraV=[]
for L in Ls:
    c=nb+len(extraV); extraV.append(L)
    n=len(L)
    for i in range(n): faces.append((L[i],L[(i+1)%n],c))
def ext(P):
    return np.vstack([P[:nb]]+[P[L].mean(0)[None] for L in extraV])
PM,PF=ext(male),ext(female); N=len(PM)
def adj(fs,n):
    r,c=[],[]
    for f in fs:
        for a,b in zip(f,f[1:]+f[:1]): r+=[a,b];c+=[b,a]
    A=sp.coo_matrix((np.ones(len(r)),(r,c)),(n,n)).tocsr();A.data[:]=1
    d=np.asarray(A.sum(1)).ravel();d[d==0]=1
    return sp.diags(1/d)@A
A=adj(faces,N); used=np.zeros(N,bool); used[np.unique(np.concatenate([list(f) for f in faces]))]=True
# --- faceless head: the skull seen as a radius per direction, blurred so features vanish but skull, brow and jaw stay
def grow(m,n):
    for _ in range(n): m=((A@m.astype(float))>0)&used
    return m
def faceless(P,J):
    eye=(np.array(J['eye.L____head'])+np.array(J['eye.R____head']))/2
    top=P[used,1].max(); C=np.array([0,eye[1]-.05,eye[2]-.80])
    chin=P[used&(P[:,2]>eye[2]-.25)&(abs(P[:,0])<.15)&(P[:,1]>eye[1]-1.6)&(P[:,1]<eye[1]-.6),1].min()
    earz=lambda p:(abs(p[:,0])>.57)&(p[:,2]<eye[2]-.45)&(p[:,2]>eye[2]-1.6)&(p[:,1]>eye[1]-.62)&(p[:,1]<eye[1]+.62)
    vb=BVHTree.FromPolygons(P.tolist(),faces)
    n=16000;i=np.arange(n)+.5;ph=np.arccos(1-2*i/n);t=np.pi*(1+5**.5)*i
    S=np.stack([np.cos(t)*np.sin(ph),np.cos(ph),np.sin(t)*np.sin(ph)],1);S=S[S[:,1]>-.93]
    hit=np.array([list(vb.ray_cast(Vector(C+x*1.75),Vector(-x))[0] or (np.nan,)*3) for x in S])
    # rays from outside can catch the shoulders; keep only near hits
    r=np.linalg.norm(hit-C,axis=1); good=np.isfinite(r)&(r<1.7)
    cap=np.nanpercentile(abs(hit[(hit[:,1]>eye[1]+.35)&(hit[:,1]<eye[1]+.6),0]),97); print('skull half width',cap)
    e=earz(hit)&(abs(hit[:,0])>cap*.97); r=np.where(e,r*(cap*.97)/np.maximum(abs(hit[:,0]),1e-6),r)
    nose=(abs(hit[:,0])<.24)&(hit[:,2]>eye[2]-.05)&(hit[:,1]<eye[1]+.12)&(hit[:,1]>eye[1]-.72)
    sock=(hit[:,1]<eye[1]+.22)&(hit[:,1]>eye[1]-.25)&(hit[:,2]>eye[2]-.6)&(abs(hit[:,0])>.1)&(abs(hit[:,0])<.6)
    W=np.where(nose,.22,1.)*np.where(sock,.25,1.); S,r,W=S[good],r[good],W[good]
    S=np.vstack([S,S*[-1,1,1]]);r=np.r_[r,r];W=np.r_[W,W]
    def rad(u,sig):
        out=np.zeros(len(u))
        for a in range(0,len(u),500):
            k=np.exp((u[a:a+500]@S.T-1)/sig**2)*W; out[a:a+500]=(k@r)/k.sum(1)
        return out
    d=P-C;dist=np.linalg.norm(d,axis=1)
    line=chin-.30+np.clip(eye[2]-.3-P[:,2],0,2)*.36
    w=np.clip((P[:,1]-line)/.30,0,1);w=w*w*(3-2*w);w[~used]=0;w[dist>2.2]=0
    front=used&(P[:,2]>eye[2]-.75)&(P[:,1]>chin-.02)&(P[:,1]<eye[1]+.55)
    messy=grow(front|(earz(P)&used),3)&(w>.02)
    head=w>.02;Q=P.copy()
    for it in range(400):
        L=A@Q; Q[messy]=Q[messy]*.35+L[messy]*.65
        if it%4==0 or it>390:
            u=Q[head]-C;q=np.linalg.norm(u,axis=1);u/=q[:,None]
            Q[head]+=u*((rad(u,.17)-q)*w[head])[:,None]
        if it==300: messy=grow(messy,4)&(w>.02)
    return Q
PM2,PF2=faceless(PM,Jm),faceless(PF,Jf)
# smooth away nipples / navel edge / genital detail
def smooth_at(P,mask,it):
    for _ in range(it): P=P*(1-mask[:,None]*.5)+(A@P)*mask[:,None]*.5
    return P
def chestmask(P,J,k):
    m=np.zeros(N)
    for s in 'LR':
        c=P[8451 if s=='L' else 8451]; 
    return m
np.savez('cage.npz',m=PM2,f=PF2,faces=np.array([list(f)+[-1]*(4-len(f)) for f in faces]),used=used,mraw=PM,nb=nb)
json.dump({'m':{k:list(v) for k,v in Jm.items()},'f':{k:list(v) for k,v in Jf.items()},'fill':extraV},open('joints.json','w'))
