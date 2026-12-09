import sys,re
def load(f):
    d={}
    for l in open(f):
        p=l.split()
        if len(p)>=2 and not l.startswith('=='):
            try: d[p[0]]=float(p[1])
            except: pass
    return d
fs=sys.argv[1:]; ds=[load(f) for f in fs]
keys=list(ds[0].keys())
print('opp'.ljust(18)+''.join(f.replace('res_','').replace('.txt','')[:9].rjust(10) for f in fs))
for k in keys: print(k.ljust(18)+''.join(('%.1f'%d.get(k,float('nan'))).rjust(10) for d in ds))
for d in ds: pass
print('avg'.ljust(18)+''.join(('%.1f'%(sum(d.values())/max(1,len(d)))).rjust(10) for d in ds))
print('avg-excl-self'.ljust(18)+''.join(('%.1f'%(sum(v for k,v in d.items() if k not in('v7','cand_e'))/max(1,len([k for k in d if k not in('v7','cand_e')])))).rjust(10) for d in ds))
