import requests,concurrent.futures,json
from pathlib import Path
catalog=requests.get('http://127.0.0.1:5174/api/library/catalog').json()['books']
def check(book):
 try:
  with requests.get(book['cover'],timeout=(4,10),stream=True) as r:
   sample=next(r.iter_content(16),b'')
   valid=r.status_code==200 and r.headers.get('content-type','').startswith('image/') and (
     sample.startswith(b'\xff\xd8') or sample.startswith(b'\x89PNG') or sample.startswith(b'RIFF') or sample.startswith(b'GIF'))
   return {'postId':book['postId'],'valid':valid,'status':r.status_code}
 except requests.RequestException as e:return {'postId':book['postId'],'valid':False,'error':type(e).__name__}
with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
 checked=list(pool.map(check,catalog))
failed=[r for r in checked if not r['valid']]
if failed:
 by_id={b['postId']:b for b in catalog}
 for item in failed:
  retry=check(by_id[item['postId']])
  checked[checked.index(item)]=retry
summary={'checked':len(checked),'valid':sum(r['valid'] for r in checked),'failed':[r for r in checked if not r['valid']]}
Path('evidence/final-comparison-2026-11-24/covers.json').write_text(json.dumps(summary),encoding='utf8')
print(json.dumps(summary))
