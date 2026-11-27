"""Localize captured public HTML, CSS, JS, fonts and images with provenance."""
import concurrent.futures as cf
import hashlib,json,re,time,html as html_module
from urllib.parse import urljoin,urlsplit,urlunsplit
from pathlib import Path
import requests
from bs4 import BeautifulSoup,Comment
from collect import ROOT,ORIGIN,HOST,UA,session

PUBLIC=ROOT/'public';PUBLIC.mkdir(exist_ok=True)
ASSETS=PUBLIC/'assets';ASSETS.mkdir(exist_ok=True)
ALLOW={HOST,'cdn.dlib.vn','cdn.jsdelivr.net','cdnjs.cloudflare.com','fonts.googleapis.com','fonts.gstatic.com','unpkg.com','soprano.dlib.vn','api.hcm.edu.vn'}
TRACKING=('googletagmanager','google-analytics','widget.subiz','storage.googleapis.com')
manifest={};failures={}
def canonical(url):
    u=urlsplit(url);return urlunsplit(('https',u.netloc,u.path,u.query,''))
def localpath(url):
    u=urlsplit(url);p=u.path or '/index';p=p.replace(':','_')
    if u.query:
        stem,sep,ext=p.rpartition('.');digest=hashlib.sha256(u.query.encode()).hexdigest()[:12]
        p=stem+'__'+digest+'.'+ext if sep else p+'__'+digest
    return '/assets/'+u.hostname+p
def allowed(url):
    u=urlsplit(url);return u.scheme in ('http','https') and u.hostname in ALLOW and not any(x in url for x in TRACKING)
def html_assets(html,base):
    urls=set()
    for m in re.finditer(r'\b(?:src|href)\s*=\s*[\x22\x27]([^\x22\x27]+)',html,re.I):
        u=urljoin(base,html_module.unescape(m.group(1)))
        if re.search(r'\.(?:css|js|mjs|svg|png|jpg|jpeg|webp|gif|ico|woff2?|ttf)(?:\?|$)',u,re.I):urls.add(u)
    for match in re.finditer(r'(?:https?:)?//[^\s\x22\x27<>\\)]+',html):
        u=urljoin(base,match.group(0))
        # Asset references in inline modules/background styles, not links, API endpoints or articles.
        if re.search(r'\.(?:css|js|mjs|svg|png|jpg|jpeg|webp|gif|woff2?|ttf)(?:\?|$)',u,re.I):urls.add(u)
    return {canonical(u) for u in urls if allowed(u)}
def dependencies(url,text,ctype):
    urls=set()
    if 'css' in ctype or urlsplit(url).path.endswith('.css'):
        for m in re.finditer(r'url\(\s*[\x22\x27]?([^\x22\x27)]+)',text):
            if not m.group(1).startswith(('data:','#')):urls.add(urljoin(url,m.group(1).strip()))
        for m in re.finditer(r'@import\s+[\x22\x27]([^\x22\x27]+)',text):urls.add(urljoin(url,m.group(1)))
    if ('javascript' in ctype or urlsplit(url).path.endswith(('.js','.mjs'))) and 'soprano.dlib.vn' in url:
        for m in re.finditer(r'[\x22\x27]((?:\./|\.\./|https://)[^\x22\x27]+\.(?:js|css)(?:\?[^\x22\x27]*)?)[\x22\x27]',text):urls.add(urljoin(url,m.group(1)))
    return {canonical(u) for u in urls if allowed(u)}
def fetch_asset(url):
    rel=localpath(url);path=PUBLIC/rel.lstrip('/');path.parent.mkdir(parents=True,exist_ok=True)
    meta=path.with_name(path.name+'.meta.json')
    raw=ROOT/'data/raw-assets'/hashlib.sha256(url.encode()).hexdigest()
    if path.exists() and meta.exists():
        d=json.loads(meta.read_text('utf-8'))
        if raw.exists():return url,d,raw.read_bytes()
        if not (any(t in d.get('content_type','') for t in ('css','javascript')) or urlsplit(url).path.endswith(('.css','.js','.mjs'))):return url,d,path.read_bytes()
    time.sleep(.1)
    try:
        captured={'/app/assets/index-y36_gVFd.css':'login-captured-index-css.network-response','/app/assets/v-calendar-CQX8sUet.css':'login-captured-v-calendar-css.network-response'}
        capture=ROOT/'evidence'/captured.get(urlsplit(url).path,'__missing__')
        if urlsplit(url).hostname==HOST and capture.exists():
            body=capture.read_bytes();ctype='text/css';status=200
        else:
            r=session().get(url,timeout=50);ctype=r.headers.get('Content-Type','');body=r.content;status=r.status_code
        if status!=200 or ('text/html' in ctype and re.search(r'\.(js|css|png|webp|svg|woff2?)(\?|$)',url)):
            return url,{'error':status,'content_type':ctype},b''
        path.write_bytes(body);d={'url':url,'local':rel,'bytes':len(body),'sha256':hashlib.sha256(body).hexdigest(),'content_type':ctype,'status':status}
        raw.parent.mkdir(parents=True,exist_ok=True)
        if any(t in ctype for t in ('css','javascript')):raw.write_bytes(body)
        meta.write_text(json.dumps(d,ensure_ascii=False),'utf-8');return url,d,body
    except Exception as exc:return url,{'error':str(exc)},b''
def rewrite_text(text,base):
    def absolute(m):
        u=m.group(0);return manifest.get(canonical(u),{}).get('local',u)
    text=re.sub(r'https?://[^\s\x22\x27<>\\)]+',absolute,text)
    if urlsplit(base).path.endswith('.css'):
        def replace(m):
            url=canonical(urljoin(base,m.group(2).strip()));return m.group(1)+manifest.get(url,{}).get('local',m.group(2))+m.group(3)
        text=re.sub(r'(url\(\s*[\x22\x27]?)([^\x22\x27)]+)([\x22\x27]?\s*\))',replace,text)
    if 'soprano.dlib.vn' in base:
        def imp(m):
            url=canonical(urljoin(base,m.group(2)));return m.group(1)+manifest.get(url,{}).get('local',m.group(2))+m.group(1)
        text=re.sub(r'([\x22\x27])((?:\./|\.\./)[^\x22\x27]+\.(?:js|css)(?:\?[^\x22\x27]*)?)\1',imp,text)
    return text
def localize(html,base):
    soup=BeautifulSoup(html,'html.parser')
    for c in soup.find_all(string=lambda t:isinstance(t,Comment)):c.extract()
    for el in soup.select('script'):
        if any(x in el.get('src','') or x in el.get_text() for x in TRACKING) or 'gtag(' in el.get_text():el.decompose()
    for el in soup.select('a[href],form[action]'):
        attr='href' if el.name=='a' else 'action';u=urlsplit(urljoin(base,el[attr]))
        if u.hostname==HOST:el[attr]=urlunsplit(('','',u.path,u.query,u.fragment))
        elif el.name=='a':el['rel']='noopener noreferrer'
    for el in soup.select('[src],link[href]'):
        attr='href' if el.name=='link' else 'src'
        if not el.get(attr):continue
        absolute=canonical(urljoin(base,el[attr]))
        if absolute in manifest:
            el[attr]=manifest[absolute]['local'];el.attrs.pop('integrity',None);el.attrs.pop('crossorigin',None)
    for el in soup.select('remote-chat-bot,remote-chatbot-v2'):
        el['chat-api']='/api/chat';el['history-api']='/api/history';el.attrs.pop('subiz-account-id',None)
    if soup.body:
        script=soup.new_tag('script',src='/local.js');soup.body.append(script)
    return rewrite_text(str(soup),base)
def main():
    pages=json.loads((ROOT/'data/pages.json').read_text('utf-8'));sources={r:(ROOT/'data/raw'/f).read_text('utf-8') for r,f in pages.items()}
    login=json.loads((ROOT/'evidence/login-current-dom.json').read_text('utf-8'))['html']
    s=BeautifulSoup(login,'html.parser')
    for el in s.select('script,link[rel=modulepreload]'):el.decompose()
    # Captured CSS-in-JS styles reproduce the observed public login screen without the private auth application.
    sources['/app/login']='<!DOCTYPE html>\n'+str(s)
    urls=set()
    for i,(route,html) in enumerate(sources.items(),1):
        urls.update(html_assets(html,ORIGIN+route))
        if i%200==0:print('Scanning pages',i,'assets discovered',len(urls),flush=True)
    for label in ('home','search','guide','about','news','activity'):
        d=json.loads((ROOT/'evidence'/f'{label}-observed.json').read_text('utf-8'))
        urls.update(canonical(u) for u in d['resources'] if allowed(u) and re.search(r'\.(?:woff2?|ttf|css|js|mjs|webp|png|svg)(?:\?|$)',u))
    seen=set();originals={}
    with cf.ThreadPoolExecutor(max_workers=6) as pool:
        while urls-seen:
            batch=sorted(urls-seen);seen.update(batch)
            for i,(url,d,body) in enumerate(pool.map(fetch_asset,batch),1):
                if 'error' in d:failures[url]=d;continue
                manifest[url]=d
                if any(t in d['content_type'] for t in ('css','javascript')) or urlsplit(url).path.endswith(('.css','.js','.mjs')):
                    try:text=body.decode('utf-8')
                    except UnicodeDecodeError:continue
                    originals[url]=text;urls.update(dependencies(url,text,d['content_type']))
                if i%100==0:print('Fetched assets',len(manifest),flush=True)
            print('Assets',len(manifest),'failures',len(failures),'next',len(urls-seen),flush=True)
    for url,text in originals.items():(PUBLIC/manifest[url]['local'].lstrip('/')).write_text(rewrite_text(text,url),'utf-8')
    (ROOT/'data/assets.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2),'utf-8')
    (ROOT/'evidence/asset-failures.json').write_text(json.dumps(failures,ensure_ascii=False,indent=2),'utf-8')
    dest=ROOT/'data/pages';dest.mkdir(exist_ok=True)
    for route,html in sources.items():
        file=hashlib.sha256(route.encode()).hexdigest()[:24]+'.html';(dest/file).write_text(localize(html,ORIGIN+route),'utf-8');pages[route]=file
    (ROOT/'data/local-pages.json').write_text(json.dumps(pages,ensure_ascii=False,indent=2),'utf-8')
    records=json.loads((ROOT/'data/catalog.json').read_text('utf-8'))
    for row in records:row['html']=localize(row['html'],ORIGIN+row['href']);row['image']=manifest.get(canonical(row['image']),{}).get('local',row['image']) if row['image'] else ''
    (ROOT/'data/local-catalog.json').write_text(json.dumps(records,ensure_ascii=False,indent=2),'utf-8')
    print('Build complete:',len(pages),'routes,',len(records),'records,',len(manifest),'assets,',sum(d['bytes'] for d in manifest.values()),'asset bytes',flush=True)
if __name__=='__main__':main()
