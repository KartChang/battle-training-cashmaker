import json,urllib.request,collections,sys
H={'User-Agent':'curl/8'}
res=collections.defaultdict(dict)
for l in open('scrims.jsonl'):
    r=json.loads(l); mid=r['r'].get('match_id')
    if not mid: continue
    try: d=json.loads(urllib.request.urlopen(urllib.request.Request('https://api.battle.training/api/matches/'+mid,headers=H),timeout=30).read())
    except Exception as e: continue
    if d.get('status')!='done': res[(r['vs'],r['seed'])][r['bot']]='pending'; continue
    pts=0
    for g in d['games']:
        w=g['winner']
        # our bot is always 'a'; with swap, a plays side 1
        mine = 1 if g['swap'] else 0
        if w is None or w==-1: pts+=0.5
        elif w==mine: pts+=1
    res[(r['vs'],r['seed'])][r['bot']]=pts
tot=collections.Counter(); n=collections.Counter()
for o,v in res.items():
    print(str(o).ljust(40), v)
    if all(isinstance(x,(int,float)) for x in v.values()) and len(v)==2:
        for b,x in v.items(): tot[b]+=x; n[b]+=2
print({b:(tot[b],n[b],round(100*tot[b]/n[b],1)) for b in tot})
for sd in sorted(set(k[1] for k in res)):
    t=collections.Counter(); m=0
    for (o,s2),v in res.items():
        if s2!=sd or len(v)<2 or not all(isinstance(x,(int,float)) for x in v.values()): continue
        m+=1
        for b,x in v.items(): t[b]+=x
    print('seed',sd,'pairs',m,dict(t))
