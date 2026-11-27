import concurrent.futures,json
from pathlib import Path
import library_backend as b
import library_media as m
import news_source as n
jobs=[(row['cover'],b.version(row)) for row in b.books()]
jobs += [(row['photo'],'') for row in n.snapshot()['homeItems'] if row.get('photo')]
def get(item):
 try:
  data,kind=m.read(*item)
  return {'good':True,'bytes':len(data),'type':kind}
 except Exception as error:return {'good':False,'error':str(error),'url':item[0]}
with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
 result=list(pool.map(get,jobs))
for index,item in enumerate(result):
 if not item['good']:result[index]=get(jobs[index])
out={'checked':len(result),'cached':sum(row['good'] for row in result),'failed':[row for row in result if not row['good']]}
Path('evidence/final-comparison-2026-11-24/media-cache.json').write_text(json.dumps(out),encoding='utf8')
print(json.dumps(out))
