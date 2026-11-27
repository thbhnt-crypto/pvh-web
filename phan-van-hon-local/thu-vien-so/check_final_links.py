import requests, concurrent.futures,json
from bs4 import BeautifulSoup
from urllib.parse import urlsplit
from pathlib import Path
base='http://127.0.0.1:5174'
core=['/','/gioi-thieu','/huong-dan','/huong-dan/noi-quy','/huong-dan/cau-hoi-thuong-gap','/huong-dan/tra-cuu','/huong-dan/muon-doc','/huong-dan/nguon-trich-dan','/danh-muc/tin-tuc-su-kien','/hoat-dong-thu-vien','/tra-cuu-truc-tuyen','/sach/17727','/doc-sach/43445','/app/login','/app']
all_routes=set(core)
for path in core:
 p=BeautifulSoup(requests.get(base+path,timeout=15).content,'html.parser')
 for a in p.select('a[href]'):
  url=urlsplit(a['href'])
  if url.scheme or not url.path.startswith('/') or url.path.startswith('/assets/'):continue
  all_routes.add(url.path+('?' + url.query if url.query else ''))
old_names=[];failures=[]
def check(path):
 r=requests.get(base+path,timeout=20)
 p=BeautifulSoup(r.content,'html.parser')
 visible=p.get_text(' ',strip=True)
 return {'path':path,'status':r.status_code,'oldName':any(name in visible for name in ['Trương Định','Trần Văn Hớn']),'title':p.title.text if p.title else ''}
with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:checked=list(pool.map(check,sorted(all_routes)))
report={'routes':len(checked),'failures':[r for r in checked if r['status']!=200],'oldNames':[r for r in checked if r['oldName']],'items':checked}
Path('evidence/final-comparison-2026-11-24/link-checks.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
print(json.dumps({k:v for k,v in report.items() if k!='items'},ensure_ascii=False))
assert not report['failures'] and not report['oldNames']
