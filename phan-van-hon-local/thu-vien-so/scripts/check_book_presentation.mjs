import assert from "node:assert/strict";
import {mkdir,writeFile} from "node:fs/promises";
import puppeteer from "file:///D:/DICH/phan-van-hon-local/web-chinh/.local/qa-deps/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js";
const out="D:/DICH/phan-van-hon-local/thu-vien-so/evidence/book-presentation-2026-11-24";await mkdir(out,{recursive:true});
const browser=await puppeteer.launch({executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:true});
const rows=[],errors=[];
try{
 const page=await browser.newPage();page.on("pageerror",e=>errors.push(e.message));
 for(const width of [1440,390]){
  await page.setViewport({width,height:1000,isMobile:width<600,hasTouch:width<600});
  await page.goto("http://127.0.0.1:5180/",{waitUntil:"networkidle0"});await page.emulateMediaFeatures([{name:"prefers-reduced-motion",value:"reduce"}]);
  await page.$eval(".book",e=>e.scrollIntoView({block:"start",behavior:"instant"}));
  await page.evaluate(async()=>{document.querySelectorAll(".book img").forEach(i=>i.loading="eager");await Promise.allSettled([...document.querySelectorAll(".book img")].map(i=>i.decode()));await document.fonts.ready;});
  const metrics=await page.evaluate(()=>{
   const items=[...document.querySelectorAll(".book-block__item")].filter(e=>{const r=e.getBoundingClientRect();return e.getClientRects().length>0&&r.left>=0&&r.right<=innerWidth;});
   return {width:innerWidth,scrollWidth:document.documentElement.scrollWidth,cards:items.length,items:items.map(e=>{const image=e.querySelector("img"),a=e.querySelector("a"),title=e.querySelector(".school-book-name"),r=image.getBoundingClientRect();return {fit:getComputedStyle(image).objectFit,border:getComputedStyle(e).borderWidth,title:title?.textContent,src:image.getAttribute("src"),href:a.getAttribute("href"),loaded:image.naturalWidth>0,imageWidth:r.width,cardWidth:e.getBoundingClientRect().width};})};
  });
  assert(metrics.scrollWidth<=metrics.width);assert(metrics.cards>=3);assert(metrics.items.every(x=>x.fit==="cover"&&x.border==="0px"&&x.title&&x.loaded&&Math.abs(x.imageWidth-x.cardWidth)<1));
  if(width===1440)await(await page.$("section.book")).screenshot({path:out+"/desktop.jpg",quality:88});else await page.screenshot({path:out+"/mobile.jpg",quality:88});
  const book=metrics.items[0];let clicked=false;for(const item of await page.$$(`.book-block__item a[href="${book.href}"]`)){const r=await item.boundingBox();if(r&&r.x>=0&&r.x+r.width<=width){await item.click();clicked=true;break;}}assert(clicked);await page.waitForSelector("[data-borrow]");assert(page.url().endsWith(book.href));
  rows.push(metrics);
 }
 assert.deepEqual(errors,[]);await writeFile(out+"/checks.json",JSON.stringify({rows,errors},null,2));console.log(JSON.stringify({passed:true,viewports:rows.map(x=>x.width),errors}));
}finally{await browser.close();}
