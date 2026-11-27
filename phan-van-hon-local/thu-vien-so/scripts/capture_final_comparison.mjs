import {mkdir,writeFile} from "node:fs/promises";
import puppeteer from "file:///D:/DICH/phan-van-hon-local/web-chinh/.local/qa-deps/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js";
const folder="D:/DICH/phan-van-hon-local/thu-vien-so/evidence/final-comparison-2026-11-24";
await mkdir(folder,{recursive:true});
const source="https://th-truongdinh-donghungthuan.hcm.dlib.vn";
const local="http://127.0.0.1:5174";
const routes=[
 ["trang-chu","/","/"],
 ["tra-cuu","/tra-cuu-truc-tuyen","/tra-cuu-truc-tuyen"],
 ["chi-tiet","/tra-cuu-truc-tuyen/9d487798c6","/sach/43445"],
 ["tin-tuc","/danh-muc/tin-tuc-su-kien","/danh-muc/tin-tuc-su-kien"],
 ["hoat-dong","/hoat-dong-thu-vien","/hoat-dong-thu-vien"],
 ["huong-dan","/huong-dan","/huong-dan"],
 ["noi-quy","/huong-dan/noi-quy","/huong-dan/noi-quy"],
 ["hoi-dap","/huong-dan/cau-hoi-thuong-gap","/huong-dan/cau-hoi-thuong-gap"],
 ["gioi-thieu","/gioi-thieu","/gioi-thieu"],
 ["dang-nhap","/app/login","/app/login"]
];
const browser=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:true});
const records=[];
const desktop=routes.flatMap(([name,s,l])=>[{name,path:s,side:"goc",base:source,width:1440,height:1000},{name,path:l,side:"ban-dung",base:local,width:1440,height:1000}]);
const mobile=routes.filter(([name])=>["trang-chu","tra-cuu","huong-dan","dang-nhap"].includes(name))
  .flatMap(([name,s,l])=>[{name:name+"-mobile",path:s,side:"goc",base:source,width:390,height:844},{name:name+"-mobile",path:l,side:"ban-dung",base:local,width:390,height:844}]);
const jobs=[...desktop,...mobile];
try {
 await Promise.all(Array.from({length:3},async()=>{
 const page=await browser.newPage();
 await page.setViewport({width:1440,height:1000});
 await page.emulateMediaFeatures([{name:"prefers-reduced-motion",value:"reduce"}]);
 while(jobs.length){
  const task=jobs.shift();const jsErrors=[];
  const onError=e=>jsErrors.push(e.message);page.on("pageerror",onError);
  try {
   await page.setViewport({width:task.width,height:task.height,isMobile:task.width<600,hasTouch:task.width<600});
   const response=await page.goto(task.base+task.path,{waitUntil:"domcontentloaded",timeout:22000});
   await page.evaluate(async()=>{
    const height=Math.min(document.body.scrollHeight,16000);
    for(let y=0;y<height;y+=850){scrollTo(0,y);await new Promise(r=>setTimeout(r,50));}
    scrollTo(0,0);
    await Promise.race([document.fonts.ready,new Promise(r=>setTimeout(r,1000))]);
    await Promise.race([Promise.allSettled([...document.images].filter(e=>e.getClientRects().length>0).map(i=>i.decode())),new Promise(r=>setTimeout(r,6500))]);
   });
   const evidence=await page.evaluate(()=>{
    const visible=e=>e.getClientRects().length>0;
    const rect=e=>{const r=e.getBoundingClientRect();return {x:Math.round(r.x),width:Math.round(r.width),height:Math.round(r.height)};};
    const count=s=>[...document.querySelectorAll(s)].filter(visible).length;
    return {
      title:document.title,url:location.href,scrollWidth:document.documentElement.scrollWidth,width:innerWidth,
      nav:[...document.querySelectorAll(".header-bot .nav-link")].filter(visible).map(e=>e.textContent.trim()),
      headings:[...document.querySelectorAll(".content h1,.content h2")].filter(visible).map(e=>e.textContent.trim()).slice(0,20),
      sections:[...document.querySelectorAll(".content>section")].map(e=>({class:e.className,...rect(e)})),
      header:document.querySelector(".header-top")?rect(document.querySelector(".header-top")):null,
      cards:count(".book-item"),quickLinks:count(".quicklink-block__item"),featureLinks:count(".featured .library-link"),
      controls:[...document.querySelectorAll("input:not([type=hidden]),select")].filter(visible).map(e=>({name:e.name,label:e.placeholder||e.getAttribute("aria-label"),options:e.options?[...e.options].map(o=>o.label.trim()):[]})),
      loadedImages:[...document.images].filter(visible).filter(e=>e.naturalWidth>0).length,
      pendingImages:[...document.images].filter(visible).filter(e=>!e.complete).length,
      brokenImages:[...document.images].filter(visible).filter(e=>e.complete&&!e.naturalWidth&&e.getAttribute("src")).map(e=>({alt:e.alt,src:e.getAttribute("src")})).slice(0,15),
      links:[...document.querySelectorAll(".content a[href]")].filter(visible).map(a=>({href:a.getAttribute("href"),label:(a.textContent.trim()||a.getAttribute("aria-label")||a.querySelector("img")?.alt||"").slice(0,100)})),
    };
   });
   await page.screenshot({path:folder+"/"+task.side+"-"+task.name+".jpg",quality:76,fullPage:true});
   records.push({...task,status:response?.status(),...evidence,jsErrors});
   console.log(task.side+" "+task.name+" "+response?.status()+" broken="+evidence.brokenImages.length);
  }catch(error){records.push({...task,error:String(error)});console.log(task.side+" "+task.name+" failed");}
  finally{page.off("pageerror",onError);}
 }
 await page.close();
 }));
}finally{await browser.close();}
await writeFile(folder+"/comparison.json",JSON.stringify({capturedAt:new Date().toISOString(),source,local,records},null,2));
console.log(JSON.stringify({captures:records.length,failed:records.filter(r=>r.error||r.status!==200).map(r=>[r.side,r.name,r.status,r.error]),candidateErrors:records.filter(r=>r.side==="ban-dung").flatMap(r=>r.jsErrors||[])}));
