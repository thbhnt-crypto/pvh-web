"""Capture public bibliographic pages for every catalog record, with the same bounded pool."""
import concurrent.futures as cf,json,time
from collect import ROOT,fetch,key
def main():
    pages=json.loads((ROOT/'data/pages.json').read_text('utf-8'))
    records=json.loads((ROOT/'data/catalog.json').read_text('utf-8'));failures={}
    with cf.ThreadPoolExecutor(max_workers=4) as pool:
        for i,(route,html,status) in enumerate(pool.map(fetch,[r['href'] for r in records]),1):
            if status==200:pages[route]=key(route)
            else:failures[route]=status
            if i%100==0:print('Public book details',i,'of',len(records),flush=True)
    (ROOT/'data/pages.json').write_text(json.dumps(pages,ensure_ascii=False,indent=2),'utf-8')
    (ROOT/'evidence/detail-collection.json').write_text(json.dumps({'records':len(records),'captured_details':sum(r['href'] in pages for r in records),'failures':failures,'captured_at':time.strftime('%Y-%m-%dT%H:%M:%S%z')},ensure_ascii=False,indent=2),'utf-8')
    print('Complete details',len(records)-len(failures),'failures',len(failures),flush=True)
if __name__=='__main__':main()
