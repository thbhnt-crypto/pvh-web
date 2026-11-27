"""Consistent Chrome MCP captures: focus each tab, await assets, freeze carousels."""
import json,re,sys
from browser_client import ROOT,chrome,text,evaluated,save
CASES=[('home','/'),('search','/tra-cuu-truc-tuyen'),('guide','/huong-dan'),('about','/gioi-thieu'),('news','/danh-muc/tin-tuc-su-kien'),('activity','/hoat-dong-thu-vien'),('login','/app/login')]
SETTLE="""async () => {
  await document.fonts.ready;
  await Promise.all([...document.images].map(i=>i.complete?Promise.resolve():new Promise(r=>{i.addEventListener('load',r,{once:true});i.addEventListener('error',r,{once:true});setTimeout(r,8000)})));
  if(window.jQuery){jQuery('.owl-carousel').trigger('stop.owl.autoplay');jQuery('.owl-carousel').trigger('to.owl.carousel',[0,0]);jQuery('.owl-carousel').trigger('refresh.owl.carousel');}
  document.querySelector('remote-chatbot-v2')?.close?.();
  window.scrollTo(0,0);
  return {title:document.title,width:innerWidth,height:innerHeight,documentWidth:document.documentElement.scrollWidth,documentHeight:document.documentElement.scrollHeight,brokenImages:[...document.images].filter(i=>i.src&&!i.naturalWidth).map(i=>i.src)};
}"""
def capture(base,prefix,viewports=('1440x1000x1','390x844x1,mobile,touch')):
    results=[]
    for viewport in viewports:
        width=viewport.split('x')[0]
        for label,path in CASES:
            new=chrome('new_page',{'url':'about:blank'});pid=int(re.findall(r'(\d+):[^\n]*\[selected\]',text(new))[-1])
            chrome('emulate',{'pageId':pid,'viewport':viewport})
            navigation=chrome('navigate_page',{'pageId':pid,'type':'url','url':base+path,'timeout':60000})
            chrome('select_page',{'pageId':pid,'bringToFront':True})
            if label=='login':
                ready=chrome('wait_for',{'pageId':pid,'text':['Đăng nhập thư viện số'],'timeout':20000});save(f'{prefix}-login-{width}-ready.json',ready)
            else:
                chrome('wait_for',{'pageId':pid,'text':['Trợ lý AI'],'timeout':15000})
            data=evaluated(chrome('evaluate_script',{'pageId':pid,'function':SETTLE,'waitForStableDom':False}))
            image=ROOT/'evidence'/f'{prefix}-{label}-{width}.png'
            shot=chrome('take_screenshot',{'pageId':pid,'fullPage':True,'filePath':str(image)})
            save(f'{prefix}-{label}-{width}-capture.json',{'pageId':pid,'data':data,'screenshot_result':shot})
            result={'label':label,'path':path,'width':int(width),'pageId':pid,'data':data,'image':str(image),'screenshot_error':shot.get('isError',False)}
            results.append(result);print(prefix,label,width,json.dumps(data,ensure_ascii=False),flush=True)
            chrome('close_page',{'pageId':pid})
    save(prefix+'-visual-captures.json',results)
if __name__=='__main__':capture(sys.argv[1],sys.argv[2])
