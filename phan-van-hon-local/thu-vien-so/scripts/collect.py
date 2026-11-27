"""Bounded, resumable capture of public school pages and catalog. No authenticated requests."""
import concurrent.futures as cf
import hashlib,json,re,time,threading
from pathlib import Path
from urllib.parse import urljoin,urlsplit,urlunsplit,parse_qs
import requests
from bs4 import BeautifulSoup

ROOT=Path(__file__).resolve().parents[1]
ORIGIN='https://th-truongdinh-donghungthuan.hcm.dlib.vn'
HOST=urlsplit(ORIGIN).hostname
UA={'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36'}
THREAD=threading.local()
def session():
    if not hasattr(THREAD,'session'):
        THREAD.session=requests.Session();THREAD.session.headers.update(UA)
    return THREAD.session
RAW=ROOT/'data/raw';RAW.mkdir(parents=True,exist_ok=True)
def key(route):return hashlib.sha256(route.encode()).hexdigest()[:24]+'.html'
def fetch(route):
    path=RAW/key(route)
    if path.exists():return route,path.read_text('utf-8'),200
    time.sleep(.25)
    try:
        r=session().get(ORIGIN+route,timeout=45)
        if r.status_code==200 and '<html' in r.text.lower():
            html=r.content.decode('utf-8');path.write_text(html,'utf-8');return route,html,200
        return route,'',r.status_code
    except Exception as exc:return route,'',str(exc)
def links(html,route):
    soup=BeautifulSoup(html,'html.parser');result=set()
    for a in soup.select('a[href]'):
        u=urlsplit(urljoin(ORIGIN+route,a['href']))
        if u.hostname!=HOST or u.path.startswith(('/app','/tra-cuu-truc-tuyen')):continue
        if u.path not in ('/','/gioi-thieu','/huong-dan','/hoat-dong-thu-vien') and not u.path.startswith(('/danh-muc/','/huong-dan/','/hoat-dong-thu-vien/')):continue
        if u.query and set(parse_qs(u.query))!={'page'}:continue
        if u.query and int(parse_qs(u.query)['page'][0])>20:continue
        result.add(urlunsplit(('','',u.path,u.query,'')))
    return result
def card_records(html):
    soup=BeautifulSoup(html,'html.parser');rows=[]
    for card in soup.select('.book-item'):
        a=card.select_one('h3 a');img=card.select_one('img')
        if not a:continue
        fields={}
        for span in card.select('.row.small span.fw-semibold'):
            fields[span.get_text(strip=True).rstrip(':')]=span.parent.get_text(' ',strip=True).split(':',1)[-1].strip()
        rows.append({'id':urlsplit(a['href']).path.rsplit('/',1)[-1],'title':a.get_text(' ',strip=True),'href':urlsplit(a['href']).path,'image':img['src'] if img else '', 'fields':fields,'html':str(card)})
    return rows
def main():
    pages={};failures={};seen=set();pending={'/','/gioi-thieu','/huong-dan','/hoat-dong-thu-vien','/danh-muc/tin-tuc-su-kien'}
    with cf.ThreadPoolExecutor(max_workers=4) as pool:
        while pending and len(seen)<140:
            batch=sorted(pending)[:min(16,140-len(seen))];pending.difference_update(batch);seen.update(batch)
            for route,html,status in pool.map(fetch,batch):
                if status==200:
                    pages[route]=key(route);pending.update(links(html,route)-seen)
                else:failures[route]=status
            print('Public pages',len(pages),'queued',len(pending),flush=True)
        home=ROOT/'evidence/home-source.network-response'
        if home.exists():(RAW/key('/')).write_text(home.read_text('utf-8'),'utf-8')
        records=[]
        routes=['/tra-cuu-truc-tuyen']+['/tra-cuu-truc-tuyen?page='+str(i) for i in range(2,321)]
        for i,(route,html,status) in enumerate(pool.map(fetch,routes),1):
            if status==200:
                pages[route]=key(route);records.extend(card_records(html))
            else:failures[route]=status
            if i%20==0:print('Catalog pages',i,'records',len(records),flush=True)
        # Exact examples of the public bibliographic detail layout; other records rendered from captured catalog metadata.
        detail_routes=[r['href'] for r in records[:5]]
        for route,html,status in pool.map(fetch,detail_routes):
            if status==200:pages[route]=key(route)
            else:failures[route]=status
    (ROOT/'data/pages.json').write_text(json.dumps(pages,ensure_ascii=False,indent=2),'utf-8')
    unique={r['id']:r for r in records}
    (ROOT/'data/catalog.json').write_text(json.dumps(list(unique.values()),ensure_ascii=False,indent=2),'utf-8')
    report={'origin':ORIGIN,'public_pages':len(pages),'catalog_pages':sum(r.startswith('/tra-cuu-truc-tuyen?') or r=='/tra-cuu-truc-tuyen' for r in pages),'catalog_records':len(unique),'failures':failures,'public_page_limit':140,'uncaptured_public_queue':sorted(pending),'captured_at':time.strftime('%Y-%m-%dT%H:%M:%S%z'),'access':'Public GET only, no authentication, no book full-text download'}
    (ROOT/'evidence/collection-report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),'utf-8');print(json.dumps(report,ensure_ascii=False)[:2000],flush=True)
if __name__=='__main__':main()
