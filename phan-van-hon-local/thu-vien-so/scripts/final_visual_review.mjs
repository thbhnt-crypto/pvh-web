import assert from "node:assert/strict";
import {writeFile} from "node:fs/promises";
import puppeteer from "file:///D:/DICH/phan-van-hon-local/web-chinh/.local/qa-deps/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js";
const base="http://127.0.0.1:8800",out="D:/DICH/phan-van-hon-local/thu-vien-so/evidence/integrated-2026-11-24";
for(let attempt=0;attempt<25;attempt++){try{const r=await fetch(base+"/thu-vien-so/api/textbooks/catalog?grade=12",{signal:AbortSignal.timeout(2000)});if(r.ok)break;}catch{}await new Promise(r=>setTimeout(r,300));}
const browser=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:true});const records=[];
try{const page=await browser.newPage();await page.emulateMediaFeatures([{name:"prefers-reduced-motion",value:"reduce"}]);
 for(const [width,path,name]of[[1440,"/thu-vien-so/","01-thu-vien-trong-cong-truong"],[1440,"/thu-vien-so/huong-dan","04-huong-dan"],[390,"/thu-vien-so/","05-mobile-home"],[390,"/thu-vien-so/huong-dan","06-mobile-guide"],[390,"/thu-vien-so/sach-giao-khoa","07-mobile-sgk"]]){
  await page.setViewport({width,height:1000,isMobile:width<600,hasTouch:width<600});assert.equal((await page.goto(base+path,{waitUntil:"networkidle0"})).status(),200);if(path.endsWith("sach-giao-khoa"))await page.waitForSelector(".textbook-card");
  const metrics=await page.evaluate(async()=>{document.querySelectorAll("img").forEach(i=>i.loading="eager");await Promise.race([Promise.allSettled([...document.images].map(i=>i.decode())),new Promise(r=>setTimeout(r,5000))]);scrollTo(0,0);await new Promise(r=>setTimeout(r,140));return {width:innerWidth,scrollWidth:document.documentElement.scrollWidth,broken:[...document.images].filter(i=>i.complete&&!i.naturalWidth&&i.getClientRects().length).map(i=>i.src),faded:[...document.querySelectorAll(".school-reveal")].filter(e=>getComputedStyle(e).opacity!=="1").length};});
  assert(metrics.scrollWidth<=metrics.width);assert.equal(metrics.broken.length,0);assert.equal(metrics.faded,0);await page.screenshot({path:out+"/"+name+".jpg",quality:86,fullPage:true});records.push({path,...metrics});
 }
 await page.goto(base+"/thu-vien-so/sach-giao-khoa?grade=12",{waitUntil:"networkidle0"});await page.waitForSelector(".textbook-card");
 await page.setCacheEnabled(false);await page.setRequestInterception(true);const blockCover=r=>/cdn3\.olm\.vn/.test(r.url())?r.abort():r.continue();page.on("request",blockCover);await page.reload({waitUntil:"networkidle0"});await page.waitForSelector(".textbook-cover.cover-unavailable");assert(await page.$eval(".textbook-cover.cover-unavailable",e=>e.textContent.includes("Chưa tải được ảnh bìa")));page.off("request",blockCover);await page.setRequestInterception(false);
 await writeFile(out+"/visual-checks.json",JSON.stringify({passed:true,records,missingCoverFallback:true},null,2));console.log(JSON.stringify({passed:true,screens:records.length,broken:0,faded:0,missingCoverFallback:true}));
}finally{await browser.close();}
