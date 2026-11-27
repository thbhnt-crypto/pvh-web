"""Check actual page navigation, controls, local data and request destinations."""
import json,re,requests,time
from pathlib import Path
from bs4 import BeautifulSoup
from urllib.parse import urlencode
from browser_client import ROOT,chrome,text,evaluated,save
from collect import session,ORIGIN
BASE='http://127.0.0.1:5180'
checks=[]
def record(name,ok,details):
    checks.append({'name':name,'passed':bool(ok),'evidence':details});print(name,'PASS' if ok else 'FAIL',json.dumps(details,ensure_ascii=False)[:600],flush=True)
def evaluate(pid,fn):return evaluated(chrome('evaluate_script',{'pageId':pid,'waitForStableDom':False,'function':fn}))
def navigate(pid,path):
    result=chrome('navigate_page',{'pageId':pid,'type':'url','url':BASE+path,'timeout':45000})
    if result.get('isError'):raise RuntimeError(text(result))
def run():
    status=requests.get(BASE+'/api/status',timeout=15).json();record('Local catalog and route service',status['catalog_records']==1600 and status['captured_routes']>=2300,status)
    routes=json.loads((ROOT/'data/local-pages.json').read_text('utf-8'));assets=json.loads((ROOT/'data/assets.json').read_text('utf-8'))
    missing=[d['local'] for d in assets.values() if not (ROOT/'public'/d['local'].lstrip('/')).is_file()]
    missing_pages=[r for r,f in routes.items() if not (ROOT/'data/pages'/f).is_file()]
    record('All captured files present',not missing and not missing_pages,{'routes':len(routes),'assets':len(assets),'missing_assets':missing,'missing_pages':missing_pages})
    for name,q in [('Title search',{'field':'title','keyword':'Vui đọc tiếng anh','category':'all'}),('Author search',{'field':'author','keyword':'Stabler David','category':'all'}),('Classification search',{'field':'classification','keyword':'ĐV13','category':'all'}),('Empty category',{'category':'school--001'})]:
        route='/tra-cuu-truc-tuyen?'+urlencode(q)
        upstream=session().get(ORIGIN+route,timeout=45);local=requests.get(BASE+route,timeout=20)
        def ids(body):return [a.get('href','').rsplit('/',1)[-1] for a in BeautifulSoup(body,'html.parser').select('.book-item h3 a')]
        real=ids(upstream.content.decode('utf-8'));replica=ids(local.content.decode('utf-8'))
        record(name,upstream.status_code==local.status_code==200 and real==replica,{'query':q,'original_ids':real,'local_ids':replica})
    new=chrome('new_page',{'url':'about:blank'});pid=int(re.findall(r'(\d+):[^\n]*\[selected\]',text(new))[-1]);chrome('emulate',{'pageId':pid,'viewport':'1440x1000x1'})
    navigate(pid,'/tra-cuu-truc-tuyen')
    evaluate(pid,"() => {let f=document.querySelector('#searchBooksForm');f.querySelector('[name=field]').value='title';f.querySelector('[name=keyword]').value='Thời thơ ấu';f.querySelector('button[type=submit]').click();return true}")
    chrome('wait_for',{'pageId':pid,'text':['Thời thơ ấu của các đại văn hào'],'timeout':15000})
    data=evaluate(pid,"() => ({url:location.href,titles:[...document.querySelectorAll('.book-item h3')].map(x=>x.innerText)})")
    record('Browser submits search form','keyword=' in data['url'] and all('Thời thơ ấu' in t for t in data['titles']) and bool(data['titles']),data)
    navigate(pid,'/tra-cuu-truc-tuyen')
    evaluate(pid,"() => {document.querySelector('.book-item h3 a').click();return true}")
    chrome('wait_for',{'pageId':pid,'text':['Phải có quy tắc chứ'],'timeout':15000})
    data=evaluate(pid,"() => ({url:location.href,text:document.querySelector('.content')?.innerText.slice(0,1600)})")
    record('Browser opens real captured book detail','/tra-cuu-truc-tuyen/9d487798c6' in data['url'] and 'NHIỀU TÁC GIẢ' in data['text'],data)
    navigate(pid,'/tra-cuu-truc-tuyen?page=320');data=evaluate(pid,"() => ({titles:[...document.querySelectorAll('.book-item h3')].map(x=>x.innerText),active:document.querySelector('.pagination .active')?.innerText})");record('Last catalog page',len(data['titles'])==5 and data['active'].strip()=='320',data)
    navigate(pid,'/huong-dan');evaluate(pid,"() => {let a=[...document.querySelectorAll('a')].find(a=>a.href.endsWith('/huong-dan/noi-quy'));a.click();return true}")
    chrome('wait_for',{'pageId':pid,'text':['Nội quy'],'timeout':15000});data=evaluate(pid,"() => ({url:location.href,title:document.title})");record('Guide opens library rules',data['url'].endswith('/huong-dan/noi-quy'),data)
    navigate(pid,'/');chrome('wait_for',{'pageId':pid,'text':['Trợ lý AI'],'timeout':15000})
    before=evaluate(pid,"() => [...document.querySelectorAll('.owl-slide .owl-item.active img')].map(i=>i.src)")
    evaluate(pid,"() => {document.querySelector('.owl-slide .owl-dot:nth-child(2)').click();return true}")
    after=evaluate(pid,"() => [...document.querySelectorAll('.owl-slide .owl-item.active img')].map(i=>i.src)")
    record('Carousel changes banner',before!=after,{'before':before,'after':after})
    evaluate(pid,"() => {document.querySelector('.chatbot-trigger').click();return true}")
    chrome('wait_for',{'pageId':pid,'text':['Nhập tin nhắn','Xin chào'],'timeout':10000})
    data=evaluate(pid,"() => ({text:document.body.innerText,fields:[...document.querySelectorAll('textarea')].map(x=>({tag:x.tagName,placeholder:x.placeholder}))})")
    record('Local assistant window opens',bool(data['fields']),data)
    save('assistant-open-snapshot.json',chrome('take_snapshot',{'pageId':pid}))
    evaluate(pid,"() => {let x=document.querySelector('textarea');x.value='Tìm sách';x.dispatchEvent(new Event('input',{bubbles:true}));return true}")
    evaluate(pid,"() => {document.querySelector('button[aria-label=\"Gửi tin nhắn\"]').click();return true}")
    chrome('wait_for',{'pageId':pid,'text':['bản dựng cục bộ','chưa được kết nối'],'timeout':10000})
    data=evaluate(pid,r"() => ({text:document.body.innerText,requests:performance.getEntriesByType('resource').filter(x=>/api\/chat|api\/history/.test(x.name)).map(x=>x.name)})")
    record('Assistant uses the local substitute',data['text'].find('bản dựng cục bộ')>=0 and all(x.startswith(BASE) for x in data['requests']),data)
    chrome('emulate',{'pageId':pid,'viewport':'390x844x1,mobile,touch'});navigate(pid,'/')
    evaluate(pid,"() => {document.querySelector('.navbar-toggler').click();return true}")
    data=evaluate(pid,"() => ({expanded:document.querySelector('.navbar-toggler').getAttribute('aria-expanded'),links:[...document.querySelectorAll('#navbarSupportedContent a')].map(a=>a.innerText)})")
    record('Mobile navigation opens',data['expanded']=='true' and len(data['links'])>=6,data)
    navigate(pid,'/app/login');evaluate(pid,"() => {document.querySelector('.dlib-input-password-icon').click();return true}")
    data=evaluate(pid,"() => ({passwordVisible:document.querySelectorAll('input[type=text]').length===2})");record('Login password visibility control',data['passwordVisible'],data)
    evaluate(pid,"() => {document.querySelector('form button').click();return true}")
    data=evaluate(pid,"() => ({message:document.querySelector('#local-service-message')?.innerText,writeResources:performance.getEntriesByType('resource').filter(r=>/login|auth|sso/i.test(r.name)&&/api/i.test(r.name)).map(r=>r.name)})")
    record('Private login is explicitly unconnected',bool(data.get('message')) and not data['writeResources'],data)
    network=text(chrome('list_network_requests',{'pageId':pid,'pageSize':200}));save('local-login-network.json',{'text':network})
    chrome('close_page',{'pageId':pid})
    report={'passed':sum(c['passed'] for c in checks),'total':len(checks),'checks':checks};save('functional-checks.json',report);print(json.dumps(report,ensure_ascii=False)[:500])
if __name__=='__main__':
    try:run()
    except Exception as exc:
        record('Unexpected test interruption',False,str(exc));save('functional-checks.json',{'passed':sum(c['passed'] for c in checks),'total':len(checks),'checks':checks});raise
