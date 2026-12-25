import bpy,numpy as np
z=np.load('cage.npz');F=[[int(k) for k in f if k>=0] for f in z['faces']]
def cc(P):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    me=bpy.data.meshes.new('m');me.from_pydata(P.tolist(),[],F);me.update()
    o=bpy.data.objects.new('o',me);bpy.context.scene.collection.objects.link(o)
    m=o.modifiers.new('s','SUBSURF');m.levels=1;m.render_levels=1;m.use_limit_surface=False
    e=o.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
    v=np.empty(len(e.vertices)*3);e.vertices.foreach_get('co',v)
    q=np.array([list(p.vertices) for p in e.polygons]);return v.reshape(-1,3),q
used=z['used'];out={}
for k in 'mf':
    v,q=cc(z[k]);u=np.unique(q);mp=-np.ones(len(v),int);mp[u]=np.arange(len(u));y0=v[u,1].min()
    out[k]=(v[u]-[0,y0,0])*.1;out[k+'y']=y0;out['q']=mp[q]
print(out['m'].shape,out['q'].shape);out['orig']=u  # first len(cage) entries of the subdivided mesh keep cage order
np.savez('sub.npz',**out)
