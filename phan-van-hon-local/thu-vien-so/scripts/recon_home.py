import json,re
from browser_client import ROOT,call,chrome,text,evaluated,save
url='https://th-truongdinh-donghungthuan.hcm.dlib.vn/'
capture=call('capture_web',{'url':url});save('home-capture.json',capture)
pages=chrome('list_pages');page_id=int(re.findall(r'(\d+):[^\n]*\[selected\]',text(pages))[-1]);save('pages.json',pages)
chrome('emulate',{'pageId':page_id,'viewport':'1440x1000x1'})
snapshot=chrome('take_snapshot',{'pageId':page_id});save('home-snapshot.json',snapshot);print(text(snapshot)[:12000],flush=True)
shot=chrome('take_screenshot',{'pageId':page_id,'fullPage':True,'filePath':str(ROOT/'evidence/original-desktop.png')});print('SCREENSHOT',text(shot),flush=True)
result=chrome('evaluate_script',{'pageId':page_id,'waitForStableDom':False,'function':"() => ({html:document.documentElement.outerHTML,links:Array.from(document.querySelectorAll('a')).map(a=>({text:a.innerText.trim(),href:a.href,html:a.outerHTML})),images:Array.from(document.images).map(i=>({src:i.currentSrc,alt:i.alt,width:i.width,height:i.height})),styles:Array.from(document.styleSheets).map(s=>({href:s.href})),viewport:{width:innerWidth,height:innerHeight,scrollHeight:document.documentElement.scrollHeight},userAgent:navigator.userAgent})"})
data=evaluated(result);save('home-dom.json',data);(ROOT/'evidence/home-dom.html').write_text(data['html'],'utf-8');print('LINKS',json.dumps(data['links'],ensure_ascii=False)[:13000],flush=True)
network=chrome('list_network_requests',{'pageId':page_id,'pageSize':150});save('home-network.json',network)
doc=chrome('get_network_request',{'pageId':page_id,'reqid':1,'responseFilePath':str(ROOT/'evidence/home-source.html')});save('home-document-request.json',doc);print('SOURCE',text(doc)[:1200],flush=True)
(ROOT/'evidence/original-page.json').write_text(json.dumps({'pageId':page_id,'url':url}),'utf-8')
