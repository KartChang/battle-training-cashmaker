import json,sys,time,urllib.request,os
K=open(os.path.expanduser('~/.config/battle-training/key')).read().strip()
H={'Authorization':'Bearer '+K,'Content-Type':'application/json','User-Agent':'curl/8'}
def post(u,b):
    req=urllib.request.Request(u,data=json.dumps(b).encode(),headers=H,method='POST')
    try: return json.loads(urllib.request.urlopen(req,timeout=60).read())
    except urllib.error.HTTPError as e: return {'err':e.code,'body':e.read().decode()[:300]}
opps=sys.argv[2].split(','); bots=sys.argv[1].split(','); seed=int(sys.argv[3]); out=sys.argv[4]
log=open(out,'a')
n=0
for o in opps:
    for b in bots:
        while True:
            r=post('https://api.battle.training/api/scrimmage',{"bot":b,"vs":o,"seed":seed,"theater":"armor"})
            if r.get('err')==429: time.sleep(15); continue
            break
        rec={'bot':b,'vs':o,'seed':seed,'r':r}; log.write(json.dumps(rec)+'\n'); log.flush(); print(b,o,str(r)[:150],flush=True)
        n+=1
        if 'err' in r and r['err']!=429 and 'limit' in r.get('body','').lower(): sys.exit(0)
        time.sleep(12.5)
