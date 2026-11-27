import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import puppeteer from "file:///D:/DICH/phan-van-hon-local/web-chinh/.local/qa-deps/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js";
const folder="D:/DICH/phan-van-hon-local/thu-vien-so/evidence/final-comparison-2026-11-24";
const comparison=JSON.parse(await readFile(folder+"/comparison.json","utf8"));
const browser=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:true});
const captures=[];
try{
 const queue=comparison.records.filter(x=>x.side==="ban-dung");
 await Promise.all(Array.from({length:2},async()=>{
  const page=await browser.newPage();await page.emulateMediaFeatures([{name:"prefers-reduced-motion",value:"reduce"}]);
  while(queue.length){
   const record=queue.shift(),errors=[];const onError=e=>errors.push(e.message);page.on("pageerror",onError);
   await page.setViewport({width:record.width,height:record.height,isMobile:record.width<600,hasTouch:record.width<600});
   const response=await page.goto("http://127.0.0.1:5180"+record.path,{waitUntil:"networkidle0",timeout:30000});assert.equal(response.status(),200);
   const evidence=await page.evaluate(async()=>{
    document.querySelectorAll("img").forEach(i=>i.loading="eager");
    await Promise.race([Promise.allSettled([...document.images].map(i=>i.decode())),new Promise(r=>setTimeout(r,6000))]);await Promise.race([document.fonts.ready,new Promise(r=>setTimeout(r,2500))]);
    return {width:innerWidth,scrollWidth:document.documentElement.scrollWidth,visibleBroken:[...document.images].filter(i=>i.getClientRects().length&&i.complete&&!i.naturalWidth).map(i=>i.src)};
   });
   assert.equal(evidence.visibleBroken.length,0,record.name);assert(evidence.scrollWidth<=evidence.width,record.name);
   await page.screenshot({path:folder+"/ban-dung-"+record.name+".jpg",quality:85,fullPage:true});
   record.jsErrors=errors;record.status=200;record.refreshedAt=new Date().toISOString();
   captures.push({name:record.name,status:response.status(),...evidence,errors});page.off("pageerror",onError);
   console.log(record.name+": captured");
  }
 }));
 await writeFile(folder+"/comparison.json",JSON.stringify(comparison,null,2));
 await writeFile("D:/DICH/phan-van-hon-local/thu-vien-so/evidence/completion-2026-11-24/main-captures.json",JSON.stringify(captures,null,2));
 assert(captures.every(x=>!x.errors.length));console.log(JSON.stringify({captures:captures.length,errors:captures.flatMap(x=>x.errors),broken:captures.flatMap(x=>x.visibleBroken)}));
}finally{await browser.close();}
