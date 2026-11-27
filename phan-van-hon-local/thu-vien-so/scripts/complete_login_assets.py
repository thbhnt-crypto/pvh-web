"""Complete assets discovered from the observed login network, including extensionless CSS."""
import concurrent.futures as cf,hashlib,json
from pathlib import Path
from bs4 import BeautifulSoup
from browser_client import ROOT,chrome,evaluated,save
import build
if __name__=='__main__':
    build.manifest=json.loads((ROOT/'data/assets.json').read_text('utf-8'))
    dom=json.loads((ROOT/'evidence/login-current-dom.json').read_text('utf-8'))['html'];soup=BeautifulSoup(dom,'html.parser')
    url=next(l['href'] for l in soup.select('link[rel=stylesheet]') if 'fonts.googleapis' in l['href'])
    raw=(ROOT/'evidence/login-fonts.network-response').read_bytes();rel=build.localpath(url);path=build.PUBLIC/rel.lstrip('/');path.parent.mkdir(parents=True,exist_ok=True)
    d={'url':url,'local':rel,'bytes':len(raw),'sha256':hashlib.sha256(raw).hexdigest(),'content_type':'text/css; charset=utf-8','status':200};build.manifest[url]=d
    path.with_name(path.name+'.meta.json').write_text(json.dumps(d),'utf-8');(ROOT/'data/raw-assets'/hashlib.sha256(url.encode()).hexdigest()).write_bytes(raw)
    # Download the fonts actually requested in the observed screen. Other glyph subsets stay unused.
    observed=json.loads((ROOT/'evidence/login-original-current-style.json').read_text('utf-8'))
    fonts=[u for u in observed['resources'] if 'fonts.gstatic.com' in u]
    with cf.ThreadPoolExecutor(max_workers=4) as pool:
        for u,data,body in pool.map(build.fetch_asset,fonts):
            if 'error' in data:raise RuntimeError(str(data))
            build.manifest[u]=data
    path.write_text(build.rewrite_text(raw.decode('utf-8'),url),'utf-8')
    # The original selector embeds its CDN URL; localizing the style attribute must localize that selector too.
    global_url='https://cdn.dlib.vn/assets/global.css?a=asx';global_path=build.PUBLIC/build.manifest[global_url]['local'].lstrip('/')
    original=(ROOT/'data/raw-assets'/hashlib.sha256(global_url.encode()).hexdigest()).read_text('utf-8')
    global_path.write_text(original.replace('https://cdn.dlib.vn/','/assets/cdn.dlib.vn/'),'utf-8')
    for el in soup.select('script,link[rel=modulepreload]'):el.decompose()
    local=build.localize('<!DOCTYPE html>\n'+str(soup),build.ORIGIN+'/app/login')
    pages=json.loads((ROOT/'data/local-pages.json').read_text('utf-8'));(ROOT/'data/pages'/pages['/app/login']).write_text(local,'utf-8')
    (ROOT/'data/assets.json').write_text(json.dumps(build.manifest,ensure_ascii=False,indent=2),'utf-8')
    print('Completed login assets',len(fonts),flush=True)
