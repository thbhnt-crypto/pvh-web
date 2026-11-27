"""Preserve observed public search responses; generic local search remains a substitute."""
import hashlib,json
from urllib.parse import urlencode
from collect import ROOT,ORIGIN,session
import build
def key(params):return urlencode(sorted((k,str(v)) for k,v in params.items() if str(v) not in ('','all') and not (k=='page' and str(v)=='1')))
if __name__=='__main__':
    build.manifest=json.loads((ROOT/'data/assets.json').read_text('utf-8'));results={};client=session()
    queries=[{'field':'title','keyword':'Vui đọc tiếng anh','page':p} for p in range(1,7)]
    queries += [{'field':'author','keyword':'Stabler David'},{'field':'classification','keyword':'ĐV13'},{'field':'classification','keyword':'V13'},{'field':'title','keyword':'Thời thơ ấu'}]
    for params in queries:
        route='/tra-cuu-truc-tuyen?'+urlencode(params);response=client.get(ORIGIN+route,timeout=45);response.raise_for_status()
        query=key(params);filename=hashlib.sha256(query.encode()).hexdigest()[:24]+'.html'
        (ROOT/'data/raw-searches').mkdir(exist_ok=True);(ROOT/'data/raw-searches'/filename).write_bytes(response.content)
        (ROOT/'data/pages'/filename).write_text(build.localize(response.content.decode('utf-8'),ORIGIN+route),'utf-8')
        results[query]=filename;print(query,flush=True)
    (ROOT/'data/observed-searches.json').write_text(json.dumps(results,ensure_ascii=False,indent=2),'utf-8')
