import json,re
from browser_client import ROOT,chrome,text,evaluated,save
origin='https://th-truongdinh-donghungthuan.hcm.dlib.vn'
cases=[('home','/'),('search','/tra-cuu-truc-tuyen'),('guide','/huong-dan'),('about','/gioi-thieu'),('news','/danh-muc/tin-tuc-su-kien'),('activity','/hoat-dong-thu-vien'),('login','/app/login')]
for label,path in cases:
    result=chrome('new_page',{'url':origin+path,'timeout':60000});pid=int(re.findall(r'(\d+):[^\n]*\[selected\]',text(result))[-1])
    chrome('emulate',{'pageId':pid,'viewport':'1440x1000x1'})
    chrome('navigate_page',{'pageId':pid,'type':'reload','timeout':60000})
    chrome('evaluate_script',{'pageId':pid,'function':"async () => {await document.fonts.ready; if(window.jQuery){jQuery('.owl-slide').trigger('stop.owl.autoplay');jQuery('.owl-slide').trigger('to.owl.carousel',[0,0]);}return {width:innerWidth,height:innerHeight}}"})
    result=chrome('take_snapshot',{'pageId':pid});save(label+'-snapshot.json',result)
    result=chrome('evaluate_script',{'pageId':pid,'waitForStableDom':False,'function':"() => ({url:location.href,title:document.title,text:document.body.innerText,html:document.documentElement.outerHTML,links:[...document.querySelectorAll('a')].map(a=>({text:a.innerText.trim(),href:a.href})),fields:[...document.querySelectorAll('input,select,textarea,button')].map(a=>({tag:a.tagName,type:a.type,name:a.name,placeholder:a.placeholder,text:a.innerText})),resources:performance.getEntriesByType('resource').map(r=>r.name),viewport:{width:innerWidth,height:innerHeight,documentWidth:document.documentElement.scrollWidth,documentHeight:document.documentElement.scrollHeight}})"})
    data=evaluated(result);save(label+'-observed.json',data)
    result=chrome('take_screenshot',{'pageId':pid,'fullPage':True,'filePath':str(ROOT/'evidence'/('original-'+label+'-1440.png'))});save(label+'-screenshot-result.json',result)
    result=chrome('list_network_requests',{'pageId':pid,'pageSize':200});save(label+'-network.json',result)
    print(label,'page',pid,'title',data['title'],'viewport',data['viewport'],'fields',json.dumps(data['fields'],ensure_ascii=False)[:1800],flush=True)
    save(label+'-page.json',{'pageId':pid,'path':path})
