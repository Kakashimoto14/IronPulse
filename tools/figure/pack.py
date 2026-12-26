import numpy as np,json,base64,struct,sys
z=np.load('final.npz');meta=json.load(open('meta.json'));out=sys.argv[1]
BONES=['pelvis','spine1','spine2','chest','neck','head']+[b+s for s in('L','R') for b in('clav','delt','uarm1','uarm2','farm1','farm2','hand','thigh','shin','foot','toe')]
for k,name in(('m','male'),('f','female')):
    P=z[k+'_pos'];n=len(P);lo=P.min(0);sc=(P.max(0)-lo)/65535
    b=b''
    def put(a):
        global B
        B+=a.tobytes(); B+=b'\0'*((-len(B))%4)
    B=b''
    put(np.round((P-lo)/sc).astype('<u2'))
    w=z[k+'_w'];o=np.argsort(-w,1)[:,:4];ww=np.take_along_axis(w,o,1);ww/=ww.sum(1)[:,None];wq=np.round(ww*255).astype(int);wq[:,0]+=255-wq.sum(1)
    put(o.astype('u1'));put(wq.astype('u1'))
    m=np.clip(z[k+'_mask']*1.25,0,1);o=np.argsort(-m,1)[:,:2];mw=np.take_along_axis(m,o,1);mw=mw*mw*(3-2*mw)
    put(np.c_[o[:,0]+1,np.round(mw[:,0]*255),o[:,1]+1,np.round(mw[:,1]*255)].astype('u1'))
    ao=np.clip(z[k+'_ao'],0,1);put(np.c_[np.round(ao*255),z[k+'_mat']].astype('u1'))
    g,r=z[k+'_grip'],z[k+'_relax'];s=np.where((abs(g).sum(1)+abs(r).sum(1))>2e-4)[0]
    dm=max(abs(g[s]).max(),abs(r[s]).max());put(s.astype('<u2'));put(np.round(g[s]/dm*32767).astype('<i2'));put(np.round(r[s]/dm*32767).astype('<i2'))
    T=z[k+'_T'];put(T.astype('<u2'))
    h=dict(nv=n,nt=len(T),nh=len(s),lo=[round(float(x),6) for x in lo],sc=[float('%.8g'%x) for x in sc],dm=float('%.6g'%dm),bones=BONES,joints=meta[k])
    js='/* Body model, built by tools/figure from CC0 MakeHuman base assets. Generated, do not edit. */\n(function(r){r.IronPulseBodies=r.IronPulseBodies||{};r.IronPulseBodies.'+name+'={head:'+json.dumps(h,separators=(',',':'))+',b64:"'+base64.b64encode(B).decode()+'"};})(typeof window!=="undefined"?window:globalThis);\n'
    open(f'{out}/body-{name}.js','w').write(js);print(name,n,len(T),len(js))
