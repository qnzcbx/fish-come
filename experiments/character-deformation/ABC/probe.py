from lab import *
SRC=ROOT.parent/"K2"
def body(tag):
    if tag=="K0":
        z=load(SRC/'k0/rest.npz')
        _,ix=np.unique(z['native'],return_index=True)
        return z['v'][ix].astype(float)*1000,z['native'][z['f']].astype(int)
    v=load(SRC/'data/K2-rest.npz')['v']
    f=load(SRC/'data/K2.npz')['f']
    return v.astype(float)*1000,f.astype(int)
def head(tag):
    q=load(SRC/'head'/f'{tag}.npz')
    v=q['v'].astype(float)*1000
    v[:,1]+=1850-v[:,1].max()
    return v,q['f'].astype(int)

