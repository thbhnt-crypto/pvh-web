import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import puppeteer from "file:///D:/DICH/phan-van-hon-local/web-chinh/.local/qa-deps/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js";
const dir="D:/DICH/phan-van-hon-local/thu-vien-so/evidence/final-comparison-2026-11-24";
const comparison=JSON.parse(await readFile(dir+"/comparison.json","utf8"));
const browser=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:true});
try{
 const page=await browser.newPage();
 await page.emulateMediaFeatures([{name:"prefers-reduced-motion",value:"reduce"}]);
 for(const name of ["trang-chu","trang-chu-mobile","tra-cuu-mobile"]){
  const record=comparison.records.find(r=>r.side==="ban-dung"&&r.name===name);
  await page.setViewport({width:record.width,height:record.height,isMobile:record.width<600,hasTouch:record.width<600});
  await page.goto("http://127.0.0.1:5180"+record.path,{waitUntil:"domcontentloaded"});
  const result=await page.evaluate(async()=>{
   const visible=e=>e.getClientRects().length>0;
   const imgs=[...document.images].filter(visible);
   imgs.forEach(i=>i.loading="eager");
   await Promise.race([Promise.allSettled(imgs.map(i=>i.decode())),new Promise(r=>setTimeout(r,18000))]);
   const height=document.body.scrollHeight;
   for(let y=0;y<height;y+=900){scrollTo(0,y);await new Promise(r=>setTimeout(r,40));}
   scrollTo(0,0);
   return {loadedImages:imgs.filter(i=>i.naturalWidth>0).length,pendingImages:imgs.filter(i=>!i.complete).length,
      brokenImages:imgs.filter(i=>i.complete&&!i.naturalWidth).map(i=>({src:i.getAttribute("src"),alt:i.alt}))};
  });
  assert.equal(result.pendingImages,0,name);
  assert.equal(result.brokenImages.length,0,name);
  Object.assign(record,result);
  await page.screenshot({path:dir+"/ban-dung-"+name+".jpg",quality:80,fullPage:true});
  if(name==="trang-chu")await page.screenshot({path:dir+"/ban-dung-trang-chu-viewport.jpg",quality:84});
  console.log(name,JSON.stringify(result));
 }
 await writeFile(dir+"/comparison.json",JSON.stringify(comparison,null,2));
}finally{await browser.close();}
