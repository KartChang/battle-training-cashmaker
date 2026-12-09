import json,glob,collections,sys
F=json.load(open(sys.argv[1]))
bots=['v7','cand_e']; data={b:{} for b in bots}
for f in glob.glob('ps/*.json'):
    b,o=f[3:-5].split('__'); data[b][o]=json.load(open(f))
opps=[o for o in data['v7'] if o in data['cand_e'] and o not in ('v7','cand_e')]
print('opps',len(opps))
rows=[]
for s in F:
    a=sum(data['v7'][o][s] for o in opps); c=sum(data['cand_e'][o][s] for o in opps)
    rows.append((s,a,c,F[s]))
for k in ['family','forest','cForest','water','rock','ruin','bld','cBlock','nObj','wsum']:
    pass
rows.sort(key=lambda r:r[3]['cForest'])
for s,a,c,f in rows: print(s, 'v7 %.1f cand %.1f diff %+.1f'%(a,c,c-a), f['family'], 'forest',f['forest'],'cF',f['cForest'],'water',f['water'],'nObj',f['nObj'],'w',f['wsum'],'blk',f['cBlock'])
tv=sum(r[1] for r in rows); tc=sum(r[2] for r in rows); oracle=sum(max(r[1],r[2]) for r in rows)
n=len(rows)*len(opps)*2
print('v7 %.1f%% cand %.1f%% oracle %.1f%%'%(100*tv/n,100*tc/n,100*oracle/n))
