import numpy as np, os
import os
D=os.environ.get('MAKEHUMAN_DATA','/tmp/mh/src/makehuman/data/')
def load_base():
    v=[];faces={};g=None
    for l in open(D+'3dobjs/base.obj'):
        if l.startswith('v '): v.append([float(x) for x in l.split()[1:4]])
        elif l.startswith('g '): g=l[2:].strip(); faces.setdefault(g,[])
        elif l.startswith('f '): faces[g].append([int(t.split('/')[0])-1 for t in l.split()[1:]])
    return np.array(v),faces
def target(p,n=19158):
    d=np.zeros((n,3))
    for l in open(D+'targets/'+p+'.target'):
        if l[0]=='#' or not l.strip(): continue
        a=l.split(); d[int(a[0])]=[float(x) for x in a[1:4]]
    return d
