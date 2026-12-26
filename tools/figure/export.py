import bpy,numpy as np,json,base64,sys
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import scipy.sparse as sp
from mh import D
z=np.load('sculpt.npz');sb=np.load('sub.npz');cg=np.load('cage.npz');J=json.load(open('joints.json'));q=z['q'];N=len(z['m'])
nb=int(cg['nb']);F=[[int(k) for k in f if k>=0] for f in cg['faces']]
S=lambda x:np.clip(x,0,1)**2*(3-2*np.clip(x,0,1))
BONES=['pelvis','spine1','spine2','chest','neck','head']+[b+s for s in('L','R') for b in('clav','delt','uarm1','uarm2','farm1','farm2','hand','thigh','shin','foot','toe')]
BI={b:i for i,b in enumerate(BONES)}
def fine2coarse(b):
    s=b[-1] if b[-2:] in('.L','.R') else '';n=b[:-2] if s else b
    if n in('root','pelvis'): return 'pelvis'
    if n in('spine05','spine04'): return 'spine1'
    if n=='spine03': return 'spine2'
    if n in('spine02','spine01','breast'): return 'chest'
    if n.startswith('neck'): return 'neck'
    m={'clavicle':'clav','shoulder01':'delt','upperarm01':'uarm1','upperarm02':'uarm2','lowerarm01':'farm1','lowerarm02':'farm2','wrist':'hand','upperleg01':'thigh','upperleg02':'thigh','lowerleg01':'shin','lowerleg02':'shin','foot':'foot'}
    if n in m: return m[n]+s
    if n.startswith('finger') or n.startswith('metacarpal'): return 'hand'+s
    if n.startswith('toe'): return 'toe'+s
    return 'head'
W=json.load(open(D+'rigs/default_weights.mhw'))['weights']
nc=len(cg['m']);C=np.zeros((nc,len(BONES)))
fing=[f'finger{i}-{j}.{s}' for s in'LR' for i in range(1,6) for j in(1,2,3)];FI={b:i for i,b in enumerate(fing)};Cf=np.zeros((nc,len(fing)))
for b,l in W.items():
    for v,w in l:
        if v<nb:
            C[v,BI[fine2coarse(b)]]+=w
            if b in FI: Cf[v,FI[b]]+=w
fill=J['fill']
for i,L in enumerate(fill): C[nb+i]=C[L].mean(0)
C/=np.maximum(C.sum(1),1e-9)[:,None]
def cc(P):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    me=bpy.data.meshes.new('m');me.from_pydata(P.tolist(),[],F);me.update();o=bpy.data.objects.new('o',me);bpy.context.scene.collection.objects.link(o)
    m=o.modifiers.new('s','SUBSURF');m.levels=1;m.use_limit_surface=False
    e=o.evaluated_get(bpy.context.evaluated_depsgraph_get()).data;v=np.empty(len(e.vertices)*3);e.vertices.foreach_get('co',v);return v.reshape(-1,3)
def subw(M):
    M=np.c_[M,np.zeros((nc,(-M.shape[1])%3))];return np.hstack([cc(M[:,i:i+3])[sb['orig']] for i in range(0,M.shape[1],3)])
WS=np.clip(subw(C)[:,:len(BONES)],0,1);WF=np.clip(subw(Cf)[:,:len(fing)],0,1)
r=np.concatenate([q[:,i] for i in range(4)]*2);c=np.concatenate([q[:,(i+1)%4] for i in range(4)]+[q[:,(i-1)%4] for i in range(4)])
A=sp.coo_matrix((np.ones(len(r)),(r,c)),(N,N)).tocsr();A.data[:]=1;A=sp.diags(1/np.asarray(A.sum(1)).ravel())@A
# soften shoulder, hip and spine transitions a little
big=[BI[b] for b in BONES if not b.startswith(('hand','farm','toe','foot'))]
soft=S(WS[:,big].sum(1))
for _ in range(6): WS=WS+(A@WS-WS)*(soft*.5)[:,None]
def vnorm(P,T):
    n=np.zeros_like(P);f=np.cross(P[T[:,1]]-P[T[:,0]],P[T[:,2]]-P[T[:,0]])
    for i in range(3): np.add.at(n,T[:,i],f)
    return n/(np.linalg.norm(n,axis=1)[:,None]+1e-12)
def rot(ax,a):
    x,y,zz=ax;K=np.array([[0,-zz,y],[zz,0,-x],[-y,x,0]]);return np.eye(3)+np.sin(a)*K+(1-np.cos(a))*K@K
def hands(k,P,curls,thumb):
    """pose the fingers with their own bones, return displaced positions"""
    y0=float(sb[k+'y']);jt=lambda n:(np.array(J[k][n])-[0,y0,0])*.1
    M=np.zeros((len(fing),4,4))
    info={}
    for s in'LR':
        wr=jt(f'wrist.{s}____head');k2=jt(f'finger2-1.{s}____head');k5=jt(f'finger5-1.{s}____head');k3=jt(f'finger3-1.{s}____head')
        d=(k3-wr);d/=np.linalg.norm(d);side=k2-k5;pn=np.cross(d,side);pn/=np.linalg.norm(pn)
        t1=jt(f'finger1-2.{s}____head')
        # palm side: the way the relaxed fingers already bend
        tip=jt(f'finger3-3.{s}____tail') if f'finger3-3.{s}____tail' in J[k] else jt(f'finger3-3.{s}____head')
        if (tip-k3-d*((tip-k3)@d))@pn<0: pn=-pn
        for i in range(1,6):
            T=np.eye(4)
            for j in(1,2,3):
                h=jt(f'finger{i}-{j}.{s}____head');tl=jt(f'finger{i}-{j}.{s}____tail');v=tl-h;v/=np.linalg.norm(v)
                if i==1:
                    ax=np.cross(v,(pn*.55+(k5-k2)/np.linalg.norm(k5-k2)*.8));ang=thumb[j-1]
                else: ax=np.cross(v,pn);ang=curls[j-1]
                ax/=np.linalg.norm(ax);R=np.eye(4);R[:3,:3]=rot(ax,np.radians(ang));R[:3,3]=h-R[:3,:3]@h
                T=T@R;M[FI[f'finger{i}-{j}.{s}']]=T
        info[s]=dict(palm=pn,wr=wr,k2=k2,k3=k3,k5=k5,d=d)
    w=WF;rest=1-w.sum(1);H=np.c_[P,np.ones(len(P))]
    out=P*rest[:,None]
    for i in range(len(fing)):
        m=w[:,i]>1e-4;out[m]+=(H[m]@M[i].T)[:,:3]*w[m,i][:,None]
    return out,info
def newton(P,b,fs,it=6):
    """slide border vertices onto the drawn hem lines"""
    X=P[b].copy();which=np.argmin(np.abs(np.stack([f(X) for f in fs],1)),1)
    for _ in range(it):
        for i,f in enumerate(fs):
            m=which==i
            if not m.any(): continue
            x=X[m];v=f(x);g=np.stack([(f(x+e)-v)/1e-4 for e in np.eye(3)*1e-4],1);X[m]=x-(v/np.maximum((g*g).sum(1),1e-9))[:,None]*g
    return X
def garment(P,fs,offset,smooth,wr,lim=9):
    f=np.min(np.stack([g(P) for g in fs],1),1);inn=f>0;Q=q[inn[q].all(1)]
    # keep one component, drop slivers
    u=np.unique(Q);mp=-np.ones(N,int);mp[u]=np.arange(len(u));Qg=mp[Q];X=P[u].copy()
    e={}
    for a in Qg:
        for i in range(4): e[(a[i],a[(i+1)%4])]=1
    bd=np.unique([a for a,b in e if (b,a) not in e]);
    n=len(u);r=np.concatenate([Qg[:,i] for i in range(4)]*2);c=np.concatenate([Qg[:,(i+1)%4] for i in range(4)]+[Qg[:,(i-1)%4] for i in range(4)])
    G=sp.coo_matrix((np.ones(len(r)),(r,c)),(n,n)).tocsr();G.data[:]=1;G=sp.diags(1/np.asarray(G.sum(1)).ravel())@G
    X[bd]=newton(X,bd,fs)
    isb=np.zeros(n,bool);isb[bd]=1
    be=np.array([(a,b) for a,b in e if (b,a) not in e]);B=sp.coo_matrix((np.ones(2*len(be)),(np.r_[be[:,0],be[:,1]],np.r_[be[:,1],be[:,0]])),(n,n)).tocsr();B=sp.diags(1/np.maximum(np.asarray(B.sum(1)).ravel(),1))@B
    def even(X,k):
        for _ in range(k): X=np.where(isb[:,None],X*.5+(B@X)*.5,X)
        return X
    X=even(X,14)
    # borders relax along themselves for an even hem
    T=np.vstack([Qg[:,[0,1,2]],Qg[:,[0,2,3]]])
    for i in range(smooth): X=np.where(isb[:,None],X,X*.4+(G@X)*.6)
    nn=vnorm(X,T)
    for _ in range(8): nn=G@nn
    nn/=np.linalg.norm(nn,axis=1)[:,None]
    X=X+nn*(offset(X)+wr(X))[:,None]
    # never dip below the skin
    bv=BVHTree.FromPolygons(P.tolist(),q.tolist())
    for _ in range(3):
        for i in range(n):
            if f[u[i]]>lim: continue
            loc,no,_i,d=bv.find_nearest(Vector(X[i]));v=(Vector(X[i])-loc).dot(no)
            if v<.0035: X[i]+=np.array(no)*(.0035-v)
        X=np.where(isb[:,None],X,X*.7+(G@X)*.3)
    X=even(X,8)
    return u,Qg,X,f
def noise(x,seed):
    rg=np.random.default_rng(seed);o=0
    for _ in range(7):
        d=rg.normal(size=3);d/=np.linalg.norm(d);o=o+np.sin(x@d*rg.uniform(35,85)+rg.uniform(0,6))
    return o/7
out={};meta={}
hidden=None
for k in'mf':
    P=z[k];y0=float(sb[k+'y']);jt=lambda n:(np.array(J[k][n])-[0,y0,0])*.1
    hip=jt('upperleg01.L____head');kn=jt('lowerleg01.L____head');ax=(kn-hip);L=np.linalg.norm(ax);ax/=L
    waist=hip[1]+(.105 if k=='m' else .10)
    A_=lambda X:np.c_[abs(X[:,0]),X[:,1:]]
    hem=.47 if k=='m' else .36
    shorts=[lambda X:waist-.12*(X[:,2]-.02)-X[:,1],lambda X:(hem*L-(A_(X)-hip)@ax)+.01*np.sin(np.arctan2(X[:,2],abs(X[:,0])-hip[0])),]
    onlyleg=lambda X:np.where(A_(X)[:,0]>.32,-1.,1.)
    def fsw(X): return np.where((abs(X[:,0])>.27),-1.,shorts[0](X))
    legt=lambda X:np.clip(((A_(X)-hip)@ax)/(hem*L),0,1)
    ex=.015 if k=='m' else .0015
    fold=lambda X:(.0055 if k=='m' else .0022)*noise(X*[1,.35,1],5)*S(legt(X)*1.6)+(.003 if k=='m' else .001)*np.sin(np.arctan2(X[:,2],abs(X[:,0])-hip[0])*7+X[:,1]*30)*S(legt(X)*1.4-.4)
    us,qs,Xs,fsv=garment(P,[fsw,shorts[1]],lambda X:.0055+ex*legt(X)**1.3,14 if k=='m' else 6,fold)
    parts=[(us,qs,Xs,2)]
    fb=None
    if k=='f':
        c=jt('spine01____head');ns=jt('neck01____head');sh=jt('upperarm01.L____head')
        lo=c[1]-.115
        top=[lambda X:np.where((abs(X[:,0])>.19)|(X[:,1]>ns[1]+.05),-1.,X[:,1]-lo),
             lambda X:(sh[0]-.018-abs(X[:,0]))+np.clip(sh[1]-.07-X[:,1],0,1)**2*22,
             lambda X:np.hypot(X[:,0]/.082,(X[:,1]-(ns[1]+.012))/np.where(X[:,2]>ns[2]-.01,.135,.085))*.08-.08]
        ut,qt,Xt,fb=garment(P,top,lambda X:.005+.004*S((X[:,2]-.02)/.05),40,lambda X:0*X[:,0],.022);parts.append((ut,qt,Xt,3))
    # hide skin well inside the clothing
    hf=fsv.copy();hide=(fsv>.022)
    if fb is not None: hide|=(fb>.010)
    qb=q[~hide[q].all(1)]
    grip,info=hands(k,P,(72,92,58),(28,30,42));relax,_=hands(k,P,(16,22,14),(4,8,8))
    ub=np.unique(qb);mp=-np.ones(N,int);mp[ub]=np.arange(len(ub))
    pos=[P[ub]];gr=[(grip-P)[ub]];rl=[(relax-P)[ub]];w=[WS[ub]];mk=[z[k+'mask'][ub]];mat=[np.ones(len(ub))];quads=[mp[qb]];base=len(ub);src=[ub]
    nq=[len(qb)]
    for u,Q,X,m in parts:
        pos.append(X);gr.append(X*0);rl.append(X*0);w.append(WS[u]);mk.append(z[k+'mask'][u]);mat.append(np.full(len(u),m));quads.append(Q+base);base+=len(u);src.append(u);nq.append(len(Q))
    pos=np.vstack(pos);gr=np.vstack(gr);rl=np.vstack(rl);w=np.vstack(w);mk=np.vstack(mk);mat=np.concatenate(mat);Q=np.vstack(quads);T=np.vstack([Q[:,[0,1,2]],Q[:,[0,2,3]]])
    # ambient occlusion in the bind pose
    bv=BVHTree.FromPolygons(pos.tolist(),T.tolist());nn=vnorm(pos,T);rg=np.random.default_rng(2);dr=rg.normal(size=(48,3));dr/=np.linalg.norm(dr,axis=1)[:,None]
    ao=np.zeros(len(pos))
    for i in range(len(pos)):
        n=nn[i];o=Vector(pos[i]+n*.0025);s=0
        for d in dr:
            v=d+n*1.02;v=Vector(v/np.linalg.norm(v))
            h=bv.ray_cast(o,v,.30)
            s+=1 if h[0] is None else min(1,h[3]/.30)**.8*.9
        ao[i]=s/len(dr)
    Ga=sp.coo_matrix((np.ones(len(Q)*4),(Q.ravel(),np.roll(Q,-1,1).ravel())),(len(pos),)*2);Ga=(Ga+Ga.T).tocsr();Ga.data[:]=1;Ga=sp.diags(1/np.maximum(np.asarray(Ga.sum(1)).ravel(),1))@Ga
    ao=ao*.5+(Ga@ao)*.5
    # creases between muscles read darker, bellies a touch lighter
    ps=pos.copy()
    for _ in range(5): ps=ps*.5+(Ga@ps)*.5
    far=ps.copy()
    for _ in range(26): far=far*.4+(Ga@far)*.6
    cv=((far-ps)*nn).sum(1)
    for _ in range(2): cv=cv*.5+(Ga@cv)*.5
    ao=np.clip(ao*(1-np.clip(cv/.0032,-.35,1)*.42),0,1)
    out[k]=dict(pos=pos,grip=gr,relax=rl,w=w,mask=mk,mat=mat,T=T,ao=ao,Q=Q)
    jm={}
    for s in'LR':
        jm.update({f'clav{s}':jt(f'clavicle.{s}____head'),f'delt{s}':jt(f'upperarm01.{s}____head'),f'uarm1{s}':jt(f'upperarm01.{s}____head'),f'uarm2{s}':jt(f'upperarm01.{s}____head'),f'farm1{s}':jt(f'lowerarm01.{s}____head'),f'farm2{s}':jt(f'lowerarm01.{s}____head'),f'hand{s}':jt(f'wrist.{s}____head'),f'thigh{s}':jt(f'upperleg01.{s}____head'),f'shin{s}':jt(f'lowerleg01.{s}____head'),f'foot{s}':jt(f'foot.{s}____head'),f'toe{s}':jt(f'toe2-1.{s}____head')})
        g=info[s];kn_=(g['k2']+g['k3']+g['k5'])/3
        jm[f'grip{s}']=g['wr']+(kn_-g['wr'])*1.0+g['palm']*.030;jm[f'palm{s}']=g['palm'];jm[f'across{s}']=(g['k2']-g['k5'])/np.linalg.norm(g['k2']-g['k5']);jm[f'point{s}']=g['d']
    hipc=(jm['thighL']+jm['thighR'])/2
    jm.update(pelvis=hipc,spine1=jt('spine04____head'),spine2=jt('spine03____head'),chest=jt('spine02____head'),neck=jt('neck01____head'),head=jt('head____head'))
    for a in jm: pass
    meta[k]={a:[round(float(x),5) for x in b] for a,b in jm.items()};meta[k]['height']=float(pos[:,1].max())
    print(k,'verts',len(pos),'tris',len(T),'gripdelta',(abs(gr).sum(1)>1e-4).sum())
np.savez('final.npz',**{f'{k}_{a}':v for k in out for a,v in out[k].items()})
json.dump(meta,open('meta.json','w'),indent=1)
from shot import scene
pal={1:(.62,.61,.6),2:(.75,.05,.04),3:(.75,.05,.04)}
I=[];cols=[]
for r_,k in enumerate('mf'):
    o=out[k]
    for i,y in enumerate((0,40,90,180)):
        I.append((o['pos']+(o['grip'] if i%2 else o['relax']),o['T'],(i*1.05,0,-1.85*r_),y));cols.append(np.array([pal[int(m)] for m in o['mat']]))
scene(I,'/tmp/figure-e1.png',(1900,1600),4.4,(1.55,0,0),samples=12,colors=cols)
g=[(out['m']['pos']+out['m']['grip']-[.5,1.08,.2],out['m']['T'],(i*.3,0,0),y) for i,y in enumerate((0,90,180,270))]
scene(g,'/tmp/figure-e2.png',(1600,420),1.2,(.45,0,0),samples=12,colors=[cols[0]]);scene([(out['f']['pos'],out['f']['T'],(i*.6,0,0),y) for i,y in enumerate((0,50,90,180))],'/tmp/figure-e3.png',(1600,500),2.2,(.9,0,1.15),samples=12,colors=[cols[4]])
