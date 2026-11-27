import assert from "node:assert/strict";
import {mkdir,writeFile} from "node:fs/promises";
import puppeteer from "file:///D:/DICH/phan-van-hon-local/web-chinh/.local/qa-deps/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js";
const out="D:/DICH/phan-van-hon-local/thu-vien-so/evidence/guide-review-2026-11-24";await mkdir(out,{recursive:true});
let ready=false;for(let attempt=0;attempt<30;attempt++){try{const r=await fetch("http://127.0.0.1:5180/huong-dan",{signal:AbortSignal.timeout(1500)});await r.body?.cancel();if(r.status===200){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,300));}assert(ready,"Library preview did not start");
const browser=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:true});
const page=await browser.newPage(),errors=[],checks=[];let completed=false;page.on("pageerror",e=>errors.push(e.message));
async function shot(name){await page.evaluate(async()=>{scrollTo(0,0);document.querySelectorAll("img").forEach(i=>i.loading="eager");await Promise.race([Promise.allSettled([...document.images].map(i=>i.decode())),new Promise(r=>setTimeout(r,3000))]);await new Promise(r=>setTimeout(r,180));});await page.screenshot({path:out+"/"+name+".jpg",quality:86,fullPage:true});}
try{
 await page.setViewport({width:1440,height:1000});await page.goto("http://127.0.0.1:5180/huong-dan",{waitUntil:"networkidle0"});
 assert.equal(await page.$$eval("[data-guide-topic]",es=>es.length),6);
 for(let i=0;i<4;i++){await page.click(`[data-guide-step="${i}"]`);assert(await page.$eval(`#guide-panel-${i}`,e=>!e.hidden));assert.equal(await page.$$eval('[role=tabpanel]',es=>es.filter(e=>!e.hidden).length),1);}
 await page.focus('[data-guide-step="3"]');await page.keyboard.press("Home");assert.equal(await page.$eval('[data-guide-step="0"]',e=>e.getAttribute("aria-selected")),"true");
 await page.type("#guide-search","mat khau");assert.equal(await page.$$eval("[data-guide-topic]",es=>es.filter(e=>!e.hidden).length),1);
 await page.$eval("#guide-search",e=>{e.value="khong-co-chu-de-xyz";e.dispatchEvent(new Event("input"));});assert(await page.$eval("#guide-empty",e=>!e.hidden));
 await page.$eval("#guide-search",e=>{e.value="";e.dispatchEvent(new Event("input"));});
 await page.click(".guide-faq summary");assert(await page.$eval(".guide-faq",e=>e.open));await shot("after-desktop");
 checks.push("Bốn bước bằng chuột/bàn phím, tìm không dấu, kết quả rỗng và hỏi đáp");
 const paths=await page.$$eval("[data-guide-topic]",es=>es.map(e=>e.getAttribute("href")));paths.push("/huong-dan/cau-hoi-thuong-gap");
 for(const path of paths){assert.equal((await page.goto("http://127.0.0.1:5180"+path,{waitUntil:"networkidle0"})).status(),200);assert(await page.$(".guide-article-main h1"));assert((await page.$$eval(".guide-article-section,.guide-faq",es=>es.length))>=3);assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await shot("article-"+path.split("/").at(-1));}
 checks.push("Bảy trang con có nội dung, mục lục và đường dẫn thực hiện");
 await page.setViewport({width:390,height:844,isMobile:true,hasTouch:true});await page.goto("http://127.0.0.1:5180/huong-dan",{waitUntil:"networkidle0"});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.click('[data-guide-step="2"]');assert(await page.$eval("#guide-panel-2",e=>!e.hidden));await shot("after-mobile");
 await page.goto("http://127.0.0.1:5180/huong-dan/tai-khoan",{waitUntil:"networkidle0"});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await shot("article-mobile");
 checks.push("Trang hướng dẫn và bài viết trên điện thoại không tràn ngang");
 await page.emulateMediaFeatures([{name:"prefers-reduced-motion",value:"reduce"}]);await page.goto("http://127.0.0.1:5180/huong-dan",{waitUntil:"networkidle0"});assert.equal(await page.$eval("[role=tabpanel]",e=>getComputedStyle(e).animationName),"none");
 assert.deepEqual(errors,[]);completed=true;console.log(JSON.stringify({passed:true,checks,errors}));
}finally{await writeFile(out+"/guide-checks.json",JSON.stringify({passed:completed,checks,errors},null,2));await browser.close();}
